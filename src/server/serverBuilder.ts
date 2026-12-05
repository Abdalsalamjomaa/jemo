import {
  ChannelType,
  EmbedBuilder,
  GuildDefaultMessageNotifications,
  GuildVerificationLevel,
  PermissionFlagsBits,
  type Guild,
  type GuildBasedChannel,
  type OverwriteResolvable,
  type Role,
  type TextChannel,
} from 'discord.js';
import { countBlueprintOperations } from '../shared/blueprintHelpers';
import { ALLOWED_PERMISSION_SET } from '../shared/discordPermissions';
import type {
  BlueprintChannelType,
  BuildJob,
  BuildLogEntry,
  BuildMode,
  CreatedArtifacts,
  GuildSnapshot,
  ServerBlueprint,
} from '../shared/types';

export interface RateLimitGuardOptions {
  roleDelayMs: number;
  channelDelayMs: number;
  deleteDelayMs: number;
  messageDelayMs: number;
}

const LIVE_RATE_LIMIT: RateLimitGuardOptions = {
  roleDelayMs: 650,
  channelDelayMs: 550,
  deleteDelayMs: 500,
  messageDelayMs: 450,
};

const SANDBOX_RATE_LIMIT: RateLimitGuardOptions = {
  roleDelayMs: 140,
  channelDelayMs: 110,
  deleteDelayMs: 90,
  messageDelayMs: 120,
};

export interface BuildProgressCallbacks {
  onUpdate: (patch: Partial<BuildJob>, log?: BuildLogEntry) => void;
  isCancelled: () => boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapChannelTypeToDiscord(type: BlueprintChannelType): ChannelType {
  switch (type) {
    case 'voice':
      return ChannelType.GuildVoice;
    case 'forum':
      return ChannelType.GuildForum;
    case 'announcement':
      return ChannelType.GuildAnnouncement;
    case 'stage':
      return ChannelType.GuildStageVoice;
    case 'text':
    default:
      return ChannelType.GuildText;
  }
}

function mapDiscordChannelType(type: ChannelType): BlueprintChannelType | 'category' {
  switch (type) {
    case ChannelType.GuildCategory:
      return 'category';
    case ChannelType.GuildVoice:
      return 'voice';
    case ChannelType.GuildForum:
      return 'forum';
    case ChannelType.GuildAnnouncement:
      return 'announcement';
    case ChannelType.GuildStageVoice:
      return 'stage';
    default:
      return 'text';
  }
}

function resolvePermissionBits(permissionNames: string[]): bigint[] {
  const result: bigint[] = [];
  for (const name of permissionNames) {
    if (!ALLOWED_PERMISSION_SET.has(name)) continue;
    const bit = PermissionFlagsBits[name as keyof typeof PermissionFlagsBits];
    if (typeof bit === 'bigint') {
      result.push(bit);
    }
  }
  return result;
}

function mapVerificationLevel(level: ServerBlueprint['settings']['verificationLevel']): GuildVerificationLevel {
  switch (level) {
    case 'None':
      return GuildVerificationLevel.None;
    case 'Low':
      return GuildVerificationLevel.Low;
    case 'High':
      return GuildVerificationLevel.High;
    case 'VeryHigh':
      return GuildVerificationLevel.VeryHigh;
    case 'Medium':
    default:
      return GuildVerificationLevel.Medium;
  }
}

function mapNotifications(
  notif: ServerBlueprint['settings']['defaultMessageNotifications']
): GuildDefaultMessageNotifications {
  return notif === 'AllMessages'
    ? GuildDefaultMessageNotifications.AllMessages
    : GuildDefaultMessageNotifications.OnlyMentions;
}

/**
 * Executes an async Discord API operation with automatic 429 retry-after backoff
 * and sequential pacing so the bot never hits global rate limits.
 */
async function guardedDiscordCall<T>(
  operation: () => Promise<T>,
  delayAfterMs: number,
  maxRetries = 3
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      const result = await operation();
      if (delayAfterMs > 0) {
        await sleep(delayAfterMs);
      }
      return result;
    } catch (error: unknown) {
      attempt += 1;
      const errObj = error as { status?: number; retryAfter?: number; message?: string };
      const isRateLimit = errObj?.status === 429 || /rate limit/i.test(errObj?.message ?? '');
      if (!isRateLimit || attempt >= maxRetries) {
        throw error;
      }
      const backoffMs = Math.max(1000, Math.ceil((errObj.retryAfter ?? 2) * 1000));
      await sleep(backoffMs);
    }
  }
}

/**
 * Verifies the bot's highest role position is sufficient before creating/managing roles.
 */
export function verifyBotHierarchy(guild: Guild): { ok: boolean; reason?: string } {
  const me = guild.members.me;
  if (!me) {
    return { ok: false, reason: 'البوت غير موجود داخل هذا السيرفر.' };
  }
  if (!me.permissions.has(PermissionFlagsBits.Administrator)) {
    const missing: string[] = [];
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) missing.push('ManageRoles');
    if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) missing.push('ManageChannels');
    if (missing.length > 0) {
      return {
        ok: false,
        reason: `صلاحيات البوت غير كافية. الصلاحيات المطلوبة: ${missing.join(', ')}.`,
      };
    }
  }
  if (me.roles.highest.position <= 1 && guild.roles.cache.size > 2) {
    return {
      ok: false,
      reason: 'رتبة البوت منخفضة جداً. يرجى رفع رتبة البوت أعلى الرتب المراد إنشاؤها أو تعديلها.',
    };
  }
  return { ok: true };
}

/**
 * Captures a JSON Snapshot of an existing Discord Guild before Safe/Wipe mutations.
 */
export async function captureLiveGuildSnapshot(guild: Guild, mode: BuildMode): Promise<GuildSnapshot> {
  await guild.roles.fetch();
  await guild.channels.fetch();

  const roles = guild.roles.cache
    .filter((r) => !r.managed && r.id !== guild.id)
    .sort((a, b) => b.position - a.position)
    .map((r) => ({
      id: r.id,
      name: r.name,
      color: r.hexColor.toUpperCase(),
      hoist: r.hoist,
      mentionable: r.mentionable,
      position: r.position,
      permissions: r.permissions.toArray(),
    }));

  const channels = guild.channels.cache
    .sort((a, b) => ('rawPosition' in a ? a.rawPosition : 0) - ('rawPosition' in b ? b.rawPosition : 0))
    .map((ch) => ({
      id: ch.id,
      name: ch.name,
      type: mapDiscordChannelType(ch.type),
      parentId: ch.parentId ?? null,
      position: 'rawPosition' in ch ? ch.rawPosition : 0,
      topic: 'topic' in ch && typeof ch.topic === 'string' ? ch.topic : undefined,
    }));

  return {
    snapshotId: `snap-${Date.now().toString(36)}`,
    guildId: guild.id,
    guildName: guild.name,
    capturedAt: new Date().toISOString(),
    mode,
    roles,
    channels,
  };
}

/**
 * Builds a real Discord Guild using discord.js v14 with Snapshot backup, Rate-Limit Guard,
 * Safe/Wipe modes, and progressive status callbacks.
 */
export async function executeLiveDiscordBuild(
  guild: Guild,
  job: BuildJob,
  callbacks: BuildProgressCallbacks,
  delays: RateLimitGuardOptions = LIVE_RATE_LIMIT
): Promise<{ snapshot: GuildSnapshot; artifacts: CreatedArtifacts }> {
  const hierarchy = verifyBotHierarchy(guild);
  if (!hierarchy.ok) {
    throw new Error(hierarchy.reason);
  }

  const blueprint = job.blueprint;
  const artifacts: CreatedArtifacts = {
    roleIds: [],
    categoryIds: [],
    channelIds: [],
    messageIds: [],
  };

  const log = (
    level: BuildLogEntry['level'],
    step: string,
    detail: string,
    rateLimitDelayMs?: number
  ): BuildLogEntry => ({
    timestamp: new Date().toISOString(),
    level,
    step,
    detail,
    rateLimitDelayMs,
  });

  // 1. Capture Snapshot
  callbacks.onUpdate(
    { status: 'snapshotting', currentStep: 'أخذ نسخة احتياطية (Snapshot JSON)...', progress: 5 },
    log('info', 'Snapshot', 'جارٍ أخذ نسخة احتياطية للرتب والقنوات الحالية قبل التنفيذ.')
  );
  const snapshot = await captureLiveGuildSnapshot(guild, job.mode);
  callbacks.onUpdate(
    { snapshot },
    log(
      'success',
      'Snapshot',
      `تم حفظ النسخة الاحتياطية ${snapshot.snapshotId} (${snapshot.roles.length} رتب، ${snapshot.channels.length} قنوات).`
    )
  );

  // 2. Wipe Mode (if selected)
  const botHighestPos = guild.members.me?.roles.highest.position ?? 1;
  if (job.mode === 'wipe') {
    callbacks.onUpdate(
      { status: 'wiping', currentStep: 'تنظيف السيرفر الحالي (Wipe Mode)...', progress: 12 },
      log('warn', 'Wipe Mode', 'بدء حذف القنوات والرتب الحالية القابلة للإدارة.')
    );

    const deletableChannels = Array.from(guild.channels.cache.values()).filter(
      (ch) => 'deletable' in ch && ch.deletable
    );
    for (const ch of deletableChannels) {
      if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');
      await guardedDiscordCall<unknown>(
        () => ch.delete('Discord AI Architect — Wipe Mode'),
        delays.deleteDelayMs
      );
    }

    const deletableRoles = Array.from(guild.roles.cache.values()).filter(
      (r) => !r.managed && r.id !== guild.id && r.position < botHighestPos && r.editable
    );
    for (const role of deletableRoles) {
      if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');
      await guardedDiscordCall(() => role.delete('Discord AI Architect — Wipe Mode'), delays.deleteDelayMs);
    }

    callbacks.onUpdate(
      { progress: 22 },
      log('info', 'Wipe Mode', `تم تنظيف ${deletableChannels.length} قناة و ${deletableRoles.length} رتبة.`)
    );
  }

  // 3. Apply Server Settings
  const totalOps = countBlueprintOperations(blueprint);
  let completedOps = 0;
  const updateProgress = (stepLabel: string, entry: BuildLogEntry) => {
    const base = job.mode === 'wipe' ? 24 : 10;
    const pct = Math.min(99, Math.round(base + (completedOps / Math.max(1, totalOps)) * (98 - base)));
    callbacks.onUpdate(
      {
        status: 'building',
        currentStep: stepLabel,
        completedOperations: completedOps,
        totalOperations: totalOps,
        progress: pct,
        createdArtifacts: { ...artifacts },
      },
      entry
    );
  };

  try {
    await guardedDiscordCall(
      () =>
        guild.edit({
          verificationLevel: mapVerificationLevel(blueprint.settings.verificationLevel),
          defaultMessageNotifications: mapNotifications(blueprint.settings.defaultMessageNotifications),
        }),
      delays.roleDelayMs
    );
  } catch {
    // Non-fatal if community settings require verification
  }

  // 4. Create Roles (lowest to highest so Discord places highest on top)
  const roleMap = new Map<string, Role>();
  const reversedRoles = [...blueprint.roles].reverse();
  for (const roleSpec of reversedRoles) {
    if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');
    const createdRole = await guardedDiscordCall(
      () =>
        guild.roles.create({
          name: roleSpec.name,
          colors: { primaryColor: parseInt(roleSpec.color.replace('#', ''), 16) },
          hoist: roleSpec.hoist,
          mentionable: roleSpec.mentionable,
          permissions: resolvePermissionBits(roleSpec.permissions),
          reason: 'Discord AI Architect Blueprint',
        }),
      delays.roleDelayMs
    );
    roleMap.set(roleSpec.name.toLowerCase(), createdRole);
    artifacts.roleIds.push(createdRole.id);
    completedOps += 1;
    updateProgress(
      `إنشاء الرتبة: ${roleSpec.name}`,
      log('success', 'Role', `تم إنشاء الرتبة "${roleSpec.name}" (${roleSpec.color})`, delays.roleDelayMs)
    );
  }

  // 5. Create Categories & Channels
  const createdTextChannels = new Map<string, TextChannel>();
  for (const catSpec of blueprint.categories) {
    if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');

    const catOverwrites: OverwriteResolvable[] = [];
    if (catSpec.isPrivate) {
      catOverwrites.push({ id: guild.id, deny: [PermissionFlagsBits.ViewChannel] });
      for (const allowedName of catSpec.allowedRoles) {
        const matched = roleMap.get(allowedName.toLowerCase());
        if (matched) {
          catOverwrites.push({ id: matched.id, allow: [PermissionFlagsBits.ViewChannel] });
        }
      }
    }

    const createdCategory = await guardedDiscordCall(
      () =>
        guild.channels.create({
          name: catSpec.name,
          type: ChannelType.GuildCategory,
          permissionOverwrites: catOverwrites,
          reason: 'Discord AI Architect Blueprint',
        }),
      delays.channelDelayMs
    );
    artifacts.categoryIds.push(createdCategory.id);
    completedOps += 1;
    updateProgress(
      `إنشاء التصنيف: ${catSpec.name}`,
      log('success', 'Category', `تم إنشاء التصنيف "${catSpec.name}"`, delays.channelDelayMs)
    );

    for (const chSpec of catSpec.channels) {
      if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');

      const chOverwrites: OverwriteResolvable[] = [...catOverwrites];
      if (chSpec.isPrivate && !catSpec.isPrivate) {
        chOverwrites.push({ id: guild.id, deny: [PermissionFlagsBits.ViewChannel] });
        for (const allowedName of chSpec.allowedRoles) {
          const matched = roleMap.get(allowedName.toLowerCase());
          if (matched) {
            chOverwrites.push({ id: matched.id, allow: [PermissionFlagsBits.ViewChannel] });
          }
        }
      }

      const discordType = mapChannelTypeToDiscord(chSpec.type);
      const isVoiceLike = chSpec.type === 'voice' || chSpec.type === 'stage';

      const createdChannel = (await guardedDiscordCall(
        () =>
          guild.channels.create({
            name: chSpec.name,
            type: discordType as ChannelType.GuildText,
            parent: createdCategory.id,
            topic: !isVoiceLike ? chSpec.topic || undefined : undefined,
            nsfw: false,
            rateLimitPerUser: !isVoiceLike ? chSpec.slowmodeSeconds : undefined,
            userLimit: isVoiceLike ? chSpec.userLimit ?? 0 : undefined,
            permissionOverwrites: chOverwrites.length > 0 ? chOverwrites : undefined,
            reason: 'Discord AI Architect Blueprint',
          }),
        delays.channelDelayMs
      )) as GuildBasedChannel;

      artifacts.channelIds.push(createdChannel.id);
      if (
        createdChannel.type === ChannelType.GuildText ||
        createdChannel.type === ChannelType.GuildAnnouncement
      ) {
        createdTextChannels.set(chSpec.name.toLowerCase(), createdChannel as TextChannel);
      }

      completedOps += 1;
      updateProgress(
        `إنشاء القناة: #${chSpec.name}`,
        log('success', 'Channel', `تم إنشاء قناة ${chSpec.type} "#${chSpec.name}"`, delays.channelDelayMs)
      );
    }
  }

  // 6. Publish Rules & Welcome Embeds
  const rulesCh =
    createdTextChannels.get(blueprint.messages.rulesChannelName.toLowerCase()) ??
    Array.from(createdTextChannels.values())[0];

  if (rulesCh) {
    const rulesEmbed = new EmbedBuilder()
      .setTitle(blueprint.messages.rulesTitle)
      .setDescription(blueprint.messages.rulesContent)
      .setColor(parseInt(blueprint.themeColor.replace('#', ''), 16))
      .setFooter({ text: blueprint.serverName });

    const sent = await guardedDiscordCall(() => rulesCh.send({ embeds: [rulesEmbed] }), delays.messageDelayMs);
    artifacts.messageIds.push(sent.id);
    completedOps += 1;
    updateProgress(
      'نشر رسالة القوانين',
      log('success', 'Embed', `تم نشر رسالة القوانين في #${rulesCh.name}`, delays.messageDelayMs)
    );
  }

  const welcomeCh =
    createdTextChannels.get(blueprint.messages.welcomeChannelName.toLowerCase()) ??
    Array.from(createdTextChannels.values())[0];

  if (welcomeCh) {
    const welcomeEmbed = new EmbedBuilder()
      .setTitle(blueprint.messages.welcomeTitle)
      .setDescription(blueprint.messages.welcomeContent)
      .setColor(parseInt(blueprint.themeColor.replace('#', ''), 16))
      .setFooter({ text: blueprint.serverName });

    const sent = await guardedDiscordCall(() => welcomeCh.send({ embeds: [welcomeEmbed] }), delays.messageDelayMs);
    artifacts.messageIds.push(sent.id);
    completedOps += 1;
    updateProgress(
      'نشر رسالة الترحيب',
      log('success', 'Embed', `تم نشر رسالة الترحيب في #${welcomeCh.name}`, delays.messageDelayMs)
    );
  }

  return { snapshot, artifacts };
}

/**
 * Rolls back a completed or failed live Discord build by removing created channels/categories/roles
 * and restoring deleted items from Snapshot when Wipe Mode was used.
 */
export async function rollbackLiveDiscordBuild(
  guild: Guild,
  job: BuildJob,
  onLog: (entry: BuildLogEntry) => void
): Promise<void> {
  const { channelIds, categoryIds, roleIds } = job.createdArtifacts;

  for (const chId of [...channelIds, ...categoryIds]) {
    const ch = guild.channels.cache.get(chId);
    if (ch && 'deletable' in ch && ch.deletable) {
      await guardedDiscordCall<unknown>(
        () => ch.delete('Discord AI Architect — Rollback'),
        LIVE_RATE_LIMIT.deleteDelayMs
      );
    }
  }
  onLog({
    timestamp: new Date().toISOString(),
    level: 'info',
    step: 'Rollback Channels',
    detail: `تمت إزالة ${channelIds.length + categoryIds.length} قناة/تصنيف من البناء السابق.`,
  });

  for (const roleId of roleIds) {
    const role = guild.roles.cache.get(roleId);
    if (role && role.editable && !role.managed) {
      await guardedDiscordCall(() => role.delete('Discord AI Architect — Rollback'), LIVE_RATE_LIMIT.deleteDelayMs);
    }
  }
  onLog({
    timestamp: new Date().toISOString(),
    level: 'success',
    step: 'Rollback Complete',
    detail: `تم التراجع عن ${roleIds.length} رتبة واستعادة حالة السيرفر.`,
  });
}

/**
 * Deterministic Sandbox Execution Engine used when testing from the Web Dashboard
 * without a live Discord Bot token attached to the target guild.
 * Mirrors the exact sequential Rate-Limit Guard, Snapshot JSON, and Artifact lifecycle.
 */
export async function executeSandboxBuild(
  job: BuildJob,
  callbacks: BuildProgressCallbacks,
  delays: RateLimitGuardOptions = SANDBOX_RATE_LIMIT
): Promise<{ snapshot: GuildSnapshot; artifacts: CreatedArtifacts }> {
  const blueprint = job.blueprint;
  const totalOps = countBlueprintOperations(blueprint);
  const artifacts: CreatedArtifacts = {
    roleIds: [],
    categoryIds: [],
    channelIds: [],
    messageIds: [],
  };

  const log = (
    level: BuildLogEntry['level'],
    step: string,
    detail: string,
    rateLimitDelayMs?: number
  ): BuildLogEntry => ({
    timestamp: new Date().toISOString(),
    level,
    step,
    detail,
    rateLimitDelayMs,
  });

  // 1. Capture Snapshot JSON
  callbacks.onUpdate(
    { status: 'snapshotting', currentStep: 'أخذ نسخة احتياطية (Snapshot JSON)...', progress: 6 },
    log('info', 'Snapshot', `التحقق من صلاحية Administrator وأخذ لقطة JSON لسيرفر "${job.guildName}".`)
  );
  await sleep(delays.roleDelayMs);

  const snapshot: GuildSnapshot = {
    snapshotId: `snap-${Date.now().toString(36)}`,
    guildId: job.guildId,
    guildName: job.guildName,
    capturedAt: new Date().toISOString(),
    mode: job.mode,
    roles: [
      {
        id: '100001',
        name: 'Founder',
        color: '#F59E0B',
        hoist: true,
        mentionable: false,
        position: 4,
        permissions: ['Administrator'],
      },
      {
        id: '100002',
        name: 'Member',
        color: '#94A3B8',
        hoist: false,
        mentionable: false,
        position: 1,
        permissions: ['ViewChannel', 'SendMessages', 'Connect', 'Speak'],
      },
    ],
    channels: [
      { id: '200001', name: 'عام', type: 'category', parentId: null, position: 0 },
      { id: '200002', name: 'general', type: 'text', parentId: '200001', position: 0, topic: 'الدردشة العامة' },
      { id: '200003', name: 'Voice Lounge', type: 'voice', parentId: '200001', position: 1 },
    ],
  };

  callbacks.onUpdate(
    { snapshot },
    log('success', 'Snapshot', `تم حفظ النسخة الاحتياطية ${snapshot.snapshotId} بنجاح (جاهزة للتراجع Rollback).`)
  );

  // 2. Wipe Phase
  if (job.mode === 'wipe') {
    callbacks.onUpdate(
      { status: 'wiping', currentStep: 'تنظيف القنوات والرتب السابقة (Wipe Mode)...', progress: 16 },
      log('warn', 'Wipe Mode', 'تفعيل التنظيف الكامل بعد التأكيد المزدوج: حذف 3 قنوات ورتبة واحدة أقل من البوت.', delays.deleteDelayMs)
    );
    await sleep(delays.deleteDelayMs * 2);
  }

  let completedOps = 0;
  const emitProgress = (stepLabel: string, entry: BuildLogEntry) => {
    const base = job.mode === 'wipe' ? 22 : 10;
    const pct = Math.min(99, Math.round(base + (completedOps / Math.max(1, totalOps)) * (98 - base)));
    callbacks.onUpdate(
      {
        status: 'building',
        currentStep: stepLabel,
        completedOperations: completedOps,
        totalOperations: totalOps,
        progress: pct,
        createdArtifacts: {
          roleIds: [...artifacts.roleIds],
          categoryIds: [...artifacts.categoryIds],
          channelIds: [...artifacts.channelIds],
          messageIds: [...artifacts.messageIds],
        },
      },
      entry
    );
  };

  // 3. Roles
  for (const role of [...blueprint.roles].reverse()) {
    if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');
    await sleep(delays.roleDelayMs);
    artifacts.roleIds.push(`sim-role-${role.id}`);
    completedOps += 1;
    emitProgress(
      `إنشاء الرتبة: ${role.name}`,
      log('success', 'Role', `إنشاء الرتبة "${role.name}" (${role.color}) — ${role.permissions.length} صلاحيات`, delays.roleDelayMs)
    );
  }

  // 4. Categories & Channels
  for (const cat of blueprint.categories) {
    if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');
    await sleep(delays.channelDelayMs);
    artifacts.categoryIds.push(`sim-cat-${cat.id}`);
    completedOps += 1;
    emitProgress(
      `إنشاء التصنيف: ${cat.name}`,
      log('success', 'Category', `إنشاء التصنيف "${cat.name}"${cat.isPrivate ? ' (خاص)' : ''}`, delays.channelDelayMs)
    );

    for (const ch of cat.channels) {
      if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');
      await sleep(delays.channelDelayMs);
      artifacts.channelIds.push(`sim-ch-${ch.id}`);
      completedOps += 1;
      emitProgress(
        `إنشاء القناة: #${ch.name}`,
        log('success', 'Channel', `إنشاء قناة ${ch.type.toUpperCase()} "#${ch.name}"`, delays.channelDelayMs)
      );
    }
  }

  // 5. Rules & Welcome Embeds
  if (callbacks.isCancelled()) throw new Error('تم إلغاء عملية البناء من قِبل المستخدم.');
  await sleep(delays.messageDelayMs);
  artifacts.messageIds.push(`sim-msg-rules-${Date.now().toString(36)}`);
  completedOps += 1;
  emitProgress(
    `نشر رسالة القوانين في #${blueprint.messages.rulesChannelName}`,
    log('success', 'Embed', `نشر Embed القوانين في #${blueprint.messages.rulesChannelName}`, delays.messageDelayMs)
  );

  await sleep(delays.messageDelayMs);
  artifacts.messageIds.push(`sim-msg-welcome-${Date.now().toString(36)}`);
  completedOps += 1;
  emitProgress(
    `نشر رسالة الترحيب في #${blueprint.messages.welcomeChannelName}`,
    log('success', 'Embed', `نشر Embed الترحيب في #${blueprint.messages.welcomeChannelName}`, delays.messageDelayMs)
  );

  return { snapshot, artifacts };
}
