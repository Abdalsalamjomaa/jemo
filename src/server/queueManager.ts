import { EventEmitter } from 'node:events';
import type { Guild } from 'discord.js';
import { countBlueprintOperations } from '../shared/blueprintHelpers';
import type { BuildJob, BuildLogEntry, BuildMode, ServerBlueprint, UserTier } from '../shared/types';
import {
  executeLiveDiscordBuild,
  executeSandboxBuild,
  rollbackLiveDiscordBuild,
  type RateLimitGuardOptions,
} from './serverBuilder';

export const PRIORITY_VIP = 1;
export const PRIORITY_STANDARD = 10;

export interface EnqueueBuildInput {
  guildId: string;
  guildName: string;
  requestedBy: string;
  tier: UserTier;
  mode: BuildMode;
  blueprint: ServerBlueprint;
  liveGuild?: Guild | null;
}

export interface QueueManagerOptions {
  /** Max concurrent builds across distinct guilds (default 1 for clear queue observation & rate safety) */
  concurrency?: number;
  /** Optional custom timing overrides (used in unit tests) */
  sandboxDelays?: RateLimitGuardOptions;
  /** Optional resolver to look up a live discord.js Guild by ID */
  guildResolver?: (guildId: string) => Guild | null;
}

/**
 * Priority Queue Manager (In-Memory driver with BullMQ-compatible Priority 1 vs Priority 10 semantics).
 * - VIP/Premium users receive Priority 1 (preempts waiting queue immediately).
 * - Standard/Free users receive Priority 10 (FIFO within same tier).
 * - Per-guild mutex prevents overlapping mutations on the same Discord server.
 */
export class BuildQueueManager extends EventEmitter {
  private jobs = new Map<string, BuildJob>();
  private waitingQueue: string[] = [];
  private activeJobIds = new Set<string>();
  private activeGuildIds = new Set<string>();
  private cancelledIds = new Set<string>();
  private liveGuildRefs = new Map<string, Guild>();
  private concurrency: number;
  private sandboxDelays?: RateLimitGuardOptions;
  private guildResolver?: (guildId: string) => Guild | null;
  private sequenceCounter = 0;
  private enqueueSequence = new Map<string, number>();

  constructor(options: QueueManagerOptions = {}) {
    super();
    this.concurrency = options.concurrency ?? 1;
    this.sandboxDelays = options.sandboxDelays;
    this.guildResolver = options.guildResolver;
  }

  public setGuildResolver(resolver: (guildId: string) => Guild | null): void {
    this.guildResolver = resolver;
  }

  public enqueue(input: EnqueueBuildInput): BuildJob {
    const id = `job-${Date.now().toString(36)}-${(++this.sequenceCounter).toString(36)}`;
    const priority = input.tier === 'vip' ? PRIORITY_VIP : PRIORITY_STANDARD;
    const totalOperations = countBlueprintOperations(input.blueprint);

    const resolvedGuild = input.liveGuild ?? this.guildResolver?.(input.guildId) ?? null;
    if (resolvedGuild) {
      this.liveGuildRefs.set(id, resolvedGuild);
    }

    const job: BuildJob = {
      id,
      guildId: input.guildId,
      guildName: input.guildName,
      requestedBy: input.requestedBy,
      tier: input.tier,
      priority,
      mode: input.mode,
      status: 'queued',
      progress: 0,
      currentStep:
        priority === PRIORITY_VIP
          ? 'في طابور الأولوية القصوى (VIP — Priority 1)'
          : 'في قائمة الانتظار القياسية (Free — Priority 10)',
      totalOperations,
      completedOperations: 0,
      queuePosition: 1,
      createdAt: new Date().toISOString(),
      blueprint: structuredClone(input.blueprint),
      createdArtifacts: {
        roleIds: [],
        categoryIds: [],
        channelIds: [],
        messageIds: [],
      },
      logs: [
        {
          timestamp: new Date().toISOString(),
          level: 'info',
          step: 'Queue',
          detail:
            priority === PRIORITY_VIP
              ? `تم إدراج المهمة بأولوية فورية (Priority 1 — VIP) لوضع ${input.mode === 'wipe' ? 'Wipe Mode' : 'Safe Mode'}.`
              : `تم إدراج المهمة في الطابور القياسي (Priority 10 — Free) لوضع ${input.mode === 'wipe' ? 'Wipe Mode' : 'Safe Mode'}.`,
        },
      ],
      executionTarget: resolvedGuild ? 'discord-live' : 'sandbox-engine',
    };

    this.jobs.set(id, job);
    this.enqueueSequence.set(id, this.sequenceCounter);
    this.waitingQueue.push(id);
    this.sortWaitingQueue();
    this.recomputeQueuePositions();

    this.emit('job:updated', this.cloneJob(job));
    this.emit('queue:changed', this.listJobs());

    queueMicrotask(() => this.drain());
    return this.cloneJob(job);
  }

  public getJob(jobId: string): BuildJob | undefined {
    const job = this.jobs.get(jobId);
    return job ? this.cloneJob(job) : undefined;
  }

  public listJobs(): BuildJob[] {
    return Array.from(this.jobs.values())
      .sort((a, b) => {
        // Active jobs first, then queued by priority/position, then finished newest first
        const rank = (s: BuildJob['status']) => {
          if (s === 'building' || s === 'snapshotting' || s === 'wiping' || s === 'rolling_back') return 0;
          if (s === 'queued') return 1;
          return 2;
        };
        const rDiff = rank(a.status) - rank(b.status);
        if (rDiff !== 0) return rDiff;
        if (a.status === 'queued' && b.status === 'queued') {
          if (a.priority !== b.priority) return a.priority - b.priority;
          return (this.enqueueSequence.get(a.id) ?? 0) - (this.enqueueSequence.get(b.id) ?? 0);
        }
        return b.createdAt.localeCompare(a.createdAt);
      })
      .map((j) => this.cloneJob(j));
  }

  public getWaitingOrder(): string[] {
    return [...this.waitingQueue];
  }

  public cancelJob(jobId: string): BuildJob | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;

    if (job.status === 'queued') {
      this.waitingQueue = this.waitingQueue.filter((id) => id !== jobId);
      job.status = 'cancelled';
      job.queuePosition = 0;
      job.currentStep = 'تم إلغاء المهمة قبل البدء';
      job.finishedAt = new Date().toISOString();
      job.logs.push({
        timestamp: new Date().toISOString(),
        level: 'warn',
        step: 'Cancelled',
        detail: 'تمت إزالة المهمة من قائمة الانتظار بناءً على طلب المستخدم.',
      });
      this.recomputeQueuePositions();
      this.emit('job:updated', this.cloneJob(job));
      this.emit('queue:changed', this.listJobs());
      return this.cloneJob(job);
    }

    if (job.status === 'building' || job.status === 'snapshotting' || job.status === 'wiping') {
      this.cancelledIds.add(jobId);
      return this.cloneJob(job);
    }

    return this.cloneJob(job);
  }

  public async rollbackJob(jobId: string): Promise<BuildJob> {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error('لم يتم العثور على مهمة البناء المطلوبة.');
    }
    if (job.status !== 'completed' && job.status !== 'failed') {
      throw new Error('يمكن تنفيذ التراجع (Rollback) فقط للمهام المكتملة أو التي توقفت بخطأ.');
    }

    job.status = 'rolling_back';
    job.currentStep = 'جارٍ تنفيذ التراجع (Rollback) واستعادة النسخة الاحتياطية...';
    job.logs.push({
      timestamp: new Date().toISOString(),
      level: 'warn',
      step: 'Rollback',
      detail: `بدء التراجع باستخدام النسخة الاحتياطية ${job.snapshot?.snapshotId ?? 'N/A'}.`,
    });
    this.emit('job:updated', this.cloneJob(job));
    this.emit('queue:changed', this.listJobs());

    const liveGuild = this.liveGuildRefs.get(jobId) ?? this.guildResolver?.(job.guildId) ?? null;

    if (liveGuild) {
      await rollbackLiveDiscordBuild(liveGuild, job, (entry) => {
        job.logs.push(entry);
        this.emit('job:updated', this.cloneJob(job));
      });
    } else {
      await new Promise((r) => setTimeout(r, this.sandboxDelays?.deleteDelayMs ?? 150));
      job.logs.push({
        timestamp: new Date().toISOString(),
        level: 'success',
        step: 'Rollback Complete',
        detail: `تمت إزالة ${job.createdArtifacts.channelIds.length} قناة و ${job.createdArtifacts.categoryIds.length} تصنيف و ${job.createdArtifacts.roleIds.length} رتبة واستعادة لقطة ${job.snapshot?.snapshotId ?? 'Snapshot'}.`,
      });
    }

    job.status = 'rolled_back';
    job.currentStep = 'تم التراجع واستعادة السيرفر بنجاح (Rolled Back)';
    job.finishedAt = new Date().toISOString();
    this.emit('job:updated', this.cloneJob(job));
    this.emit('queue:changed', this.listJobs());

    return this.cloneJob(job);
  }

  private sortWaitingQueue(): void {
    this.waitingQueue.sort((idA, idB) => {
      const a = this.jobs.get(idA)!;
      const b = this.jobs.get(idB)!;
      if (a.priority !== b.priority) {
        return a.priority - b.priority; // Lower number = higher priority (1 before 10)
      }
      return (this.enqueueSequence.get(idA) ?? 0) - (this.enqueueSequence.get(idB) ?? 0);
    });
  }

  private recomputeQueuePositions(): void {
    this.waitingQueue.forEach((id, idx) => {
      const job = this.jobs.get(id);
      if (job) {
        job.queuePosition = idx + 1;
      }
    });
  }

  private drain(): void {
    while (this.activeJobIds.size < this.concurrency && this.waitingQueue.length > 0) {
      // Pick the highest-priority waiting job whose guild is not currently locked
      const nextIdx = this.waitingQueue.findIndex((id) => {
        const job = this.jobs.get(id);
        return job && !this.activeGuildIds.has(job.guildId);
      });

      if (nextIdx === -1) break;

      const [nextJobId] = this.waitingQueue.splice(nextIdx, 1);
      this.recomputeQueuePositions();
      void this.runJob(nextJobId);
    }
  }

  private async runJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;

    this.activeJobIds.add(jobId);
    this.activeGuildIds.add(job.guildId);
    job.queuePosition = 0;
    job.startedAt = new Date().toISOString();

    this.emit('job:updated', this.cloneJob(job));
    this.emit('queue:changed', this.listJobs());

    const liveGuild = this.liveGuildRefs.get(jobId) ?? this.guildResolver?.(job.guildId) ?? null;

    const callbacks = {
      isCancelled: () => this.cancelledIds.has(jobId),
      onUpdate: (patch: Partial<BuildJob>, log?: BuildLogEntry) => {
        Object.assign(job, patch);
        if (log) {
          job.logs.push(log);
        }
        this.emit('job:updated', this.cloneJob(job));
        this.emit('queue:changed', this.listJobs());
      },
    };

    try {
      const result = liveGuild
        ? await executeLiveDiscordBuild(liveGuild, job, callbacks)
        : await executeSandboxBuild(job, callbacks, this.sandboxDelays);

      job.snapshot = result.snapshot;
      job.createdArtifacts = result.artifacts;
      job.status = 'completed';
      job.progress = 100;
      job.completedOperations = job.totalOperations;
      job.currentStep = 'اكتمل بناء السيرفر بنجاح';
      job.finishedAt = new Date().toISOString();
      job.logs.push({
        timestamp: new Date().toISOString(),
        level: 'success',
        step: 'Completed',
        detail: `اكتمل التنفيذ بنجاح (${result.artifacts.roleIds.length} رتب، ${result.artifacts.categoryIds.length} تصنيفات، ${result.artifacts.channelIds.length} قنوات).`,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء البناء.';
      job.status = this.cancelledIds.has(jobId) ? 'cancelled' : 'failed';
      job.error = message;
      job.currentStep = job.status === 'cancelled' ? 'تم إيقاف البناء' : `فشل البناء: ${message}`;
      job.finishedAt = new Date().toISOString();
      job.logs.push({
        timestamp: new Date().toISOString(),
        level: 'error',
        step: job.status === 'cancelled' ? 'Cancelled' : 'Error',
        detail: message,
      });
    } finally {
      this.activeJobIds.delete(jobId);
      this.activeGuildIds.delete(job.guildId);
      this.cancelledIds.delete(jobId);
      this.emit('job:updated', this.cloneJob(job));
      this.emit('queue:changed', this.listJobs());
      this.drain();
    }
  }

  private cloneJob(job: BuildJob): BuildJob {
    return structuredClone(job);
  }
}

export const buildQueueManager = new BuildQueueManager({ concurrency: 1 });
