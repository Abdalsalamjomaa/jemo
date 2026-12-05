import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESET_BLUEPRINTS } from './demoData';
import { BuildQueueManager, PRIORITY_STANDARD, PRIORITY_VIP } from './queueManager';

const FAST_DELAYS = {
  roleDelayMs: 5,
  channelDelayMs: 5,
  deleteDelayMs: 5,
  messageDelayMs: 5,
};

test('Priority 1 (VIP) preempts Priority 10 (Free) jobs waiting in the queue', async () => {
  const queue = new BuildQueueManager({ concurrency: 1, sandboxDelays: FAST_DELAYS });
  const bp = structuredClone(PRESET_BLUEPRINTS.gaming.blueprint);

  // Job 1 starts immediately on drain; Jobs 2, 3, 4 enter waitingQueue synchronously
  const job1 = queue.enqueue({
    guildId: 'g-1',
    guildName: 'Guild 1',
    requestedBy: 'user1',
    tier: 'free',
    mode: 'safe',
    blueprint: bp,
  });

  const freeJobA = queue.enqueue({
    guildId: 'g-2',
    guildName: 'Guild 2',
    requestedBy: 'user2',
    tier: 'free',
    mode: 'safe',
    blueprint: bp,
  });

  const freeJobB = queue.enqueue({
    guildId: 'g-3',
    guildName: 'Guild 3',
    requestedBy: 'user3',
    tier: 'free',
    mode: 'safe',
    blueprint: bp,
  });

  const vipJob = queue.enqueue({
    guildId: 'g-4',
    guildName: 'Guild 4 VIP',
    requestedBy: 'vip_user',
    tier: 'vip',
    mode: 'safe',
    blueprint: bp,
  });

  assert.equal(vipJob.priority, PRIORITY_VIP);
  assert.equal(freeJobA.priority, PRIORITY_STANDARD);

  // Before microtask drains, waiting order should place VIP first ahead of Free jobs
  const orderBeforeDrain = queue.getWaitingOrder();
  assert.equal(orderBeforeDrain[0], vipJob.id);
  assert.equal(orderBeforeDrain[1], job1.id);
  assert.equal(orderBeforeDrain[2], freeJobA.id);
  assert.equal(orderBeforeDrain[3], freeJobB.id);

  // Wait for all jobs to complete
  await new Promise<void>((resolve) => {
    const check = () => {
      const allDone = queue
        .listJobs()
        .every((j) => j.status === 'completed' || j.status === 'failed');
      if (allDone) {
        queue.off('queue:changed', check);
        resolve();
      }
    };
    queue.on('queue:changed', check);
    check();
  });

  const finishedVip = queue.getJob(vipJob.id)!;
  const finishedFreeB = queue.getJob(freeJobB.id)!;
  assert.equal(finishedVip.status, 'completed');
  assert.equal(finishedVip.progress, 100);
  assert.ok(finishedVip.snapshot?.snapshotId);
  assert.ok(finishedVip.startedAt! <= finishedFreeB.startedAt!);
});

test('Completed job captures Snapshot JSON and supports Rollback transition', async () => {
  const queue = new BuildQueueManager({ concurrency: 1, sandboxDelays: FAST_DELAYS });
  const bp = structuredClone(PRESET_BLUEPRINTS.store.blueprint);

  const job = queue.enqueue({
    guildId: 'g-rollback',
    guildName: 'Store Server',
    requestedBy: 'admin',
    tier: 'vip',
    mode: 'wipe',
    blueprint: bp,
  });

  await new Promise<void>((resolve) => {
    const check = () => {
      const current = queue.getJob(job.id);
      if (current?.status === 'completed') {
        queue.off('queue:changed', check);
        resolve();
      }
    };
    queue.on('queue:changed', check);
    check();
  });

  const completed = queue.getJob(job.id)!;
  assert.equal(completed.status, 'completed');
  assert.ok(completed.snapshot);
  assert.ok(completed.createdArtifacts.roleIds.length > 0);
  assert.ok(completed.createdArtifacts.channelIds.length > 0);

  const rolled = await queue.rollbackJob(job.id);
  assert.equal(rolled.status, 'rolled_back');
});
