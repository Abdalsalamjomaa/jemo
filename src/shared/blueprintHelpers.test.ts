import assert from 'node:assert/strict';
import test from 'node:test';
import { PRESET_BLUEPRINTS } from '../server/demoData';
import {
  addCategory,
  addChannelToCategory,
  countBlueprintOperations,
  moveChannel,
  reorderCategories,
} from './blueprintHelpers';
import { hasAdministratorPermission } from './discordPermissions';

test('hasAdministratorPermission detects 0x8 Administrator bit accurately', () => {
  assert.equal(hasAdministratorPermission('8'), true);
  assert.equal(hasAdministratorPermission('2147483656'), true);
  assert.equal(hasAdministratorPermission('104324673'), false);
  assert.equal(hasAdministratorPermission('0'), false);
  assert.equal(hasAdministratorPermission('not-a-number'), false);
});

test('reorderCategories moves category cleanly without mutating original', () => {
  const original = structuredClone(PRESET_BLUEPRINTS.dev.blueprint);
  const firstId = original.categories[0].id;
  const secondId = original.categories[1].id;

  const updated = reorderCategories(original, 0, 1);
  assert.equal(updated.categories[0].id, secondId);
  assert.equal(updated.categories[1].id, firstId);
  assert.equal(original.categories[0].id, firstId);
});

test('moveChannel moves channel across categories and preserves metadata', () => {
  const bp = structuredClone(PRESET_BLUEPRINTS.dev.blueprint);
  const sourceCat = bp.categories[0];
  const targetCat = bp.categories[1];
  const channelToMove = sourceCat.channels[0];

  const updated = moveChannel(bp, sourceCat.id, channelToMove.id, targetCat.id, 0);
  assert.equal(
    updated.categories[0].channels.some((c) => c.id === channelToMove.id),
    false
  );
  assert.equal(updated.categories[1].channels[0].id, channelToMove.id);
});

test('addCategory, addChannelToCategory, and countBlueprintOperations stay consistent', () => {
  const base = structuredClone(PRESET_BLUEPRINTS.gaming.blueprint);
  const baseCount = countBlueprintOperations(base);

  const withCat = addCategory(base, 'بطولات خاصة');
  const addedCat = withCat.categories[withCat.categories.length - 1];
  const { blueprint: withCh } = addChannelToCategory(withCat, addedCat.id, {
    name: 'النهائي',
    type: 'stage',
    topic: 'البث النهائي',
    nsfw: false,
    slowmodeSeconds: 0,
    isPrivate: false,
    allowedRoles: [],
  });

  assert.equal(countBlueprintOperations(withCh), baseCount + 2);
});
