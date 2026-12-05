import type {
  BlueprintCategory,
  BlueprintChannel,
  BlueprintRole,
  ServerBlueprint,
} from './types';

export function countBlueprintOperations(blueprint: ServerBlueprint): number {
  const roleOps = blueprint.roles.length;
  const catOps = blueprint.categories.length;
  const channelOps = blueprint.categories.reduce((sum, c) => sum + c.channels.length, 0);
  const messageOps = 2; // Rules + Welcome embeds
  return roleOps + catOps + channelOps + messageOps;
}

export function reorderCategories(
  blueprint: ServerBlueprint,
  sourceIndex: number,
  targetIndex: number
): ServerBlueprint {
  if (
    sourceIndex === targetIndex ||
    sourceIndex < 0 ||
    targetIndex < 0 ||
    sourceIndex >= blueprint.categories.length ||
    targetIndex >= blueprint.categories.length
  ) {
    return blueprint;
  }

  const next = [...blueprint.categories];
  const [moved] = next.splice(sourceIndex, 1);
  next.splice(targetIndex, 0, moved);
  return { ...blueprint, categories: next };
}

export function moveChannel(
  blueprint: ServerBlueprint,
  sourceCategoryId: string,
  channelId: string,
  targetCategoryId: string,
  targetIndex?: number
): ServerBlueprint {
  const sourceCat = blueprint.categories.find((c) => c.id === sourceCategoryId);
  const targetCat = blueprint.categories.find((c) => c.id === targetCategoryId);
  if (!sourceCat || !targetCat) return blueprint;

  const movingChannel = sourceCat.channels.find((ch) => ch.id === channelId);
  if (!movingChannel) return blueprint;

  const nextCategories = blueprint.categories.map((cat) => {
    if (cat.id === sourceCategoryId && cat.id === targetCategoryId) {
      const filtered = cat.channels.filter((ch) => ch.id !== channelId);
      const insertAt =
        targetIndex !== undefined
          ? Math.max(0, Math.min(filtered.length, targetIndex))
          : filtered.length;
      filtered.splice(insertAt, 0, movingChannel);
      return { ...cat, channels: filtered };
    }
    if (cat.id === sourceCategoryId) {
      return {
        ...cat,
        channels: cat.channels.filter((ch) => ch.id !== channelId),
      };
    }
    if (cat.id === targetCategoryId) {
      const nextChannels = [...cat.channels];
      const insertAt =
        targetIndex !== undefined
          ? Math.max(0, Math.min(nextChannels.length, targetIndex))
          : nextChannels.length;
      nextChannels.splice(insertAt, 0, movingChannel);
      return { ...cat, channels: nextChannels };
    }
    return cat;
  });

  return { ...blueprint, categories: nextCategories };
}

export function addCategory(blueprint: ServerBlueprint, name: string): ServerBlueprint {
  const id = `cat-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  const newCategory: BlueprintCategory = {
    id,
    name: name.trim() || 'قسم جديد',
    isPrivate: false,
    allowedRoles: [],
    channels: [],
  };
  return {
    ...blueprint,
    categories: [...blueprint.categories, newCategory],
  };
}

export function deleteCategory(blueprint: ServerBlueprint, categoryId: string): ServerBlueprint {
  if (blueprint.categories.length <= 1) return blueprint;
  return {
    ...blueprint,
    categories: blueprint.categories.filter((c) => c.id !== categoryId),
  };
}

export function addChannelToCategory(
  blueprint: ServerBlueprint,
  categoryId: string,
  channel: Omit<BlueprintChannel, 'id'>
): { blueprint: ServerBlueprint; newChannelId: string } {
  const newChannelId = `ch-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  const nextCategories = blueprint.categories.map((cat) => {
    if (cat.id !== categoryId) return cat;
    return {
      ...cat,
      channels: [...cat.channels, { ...channel, id: newChannelId }],
    };
  });
  return {
    blueprint: { ...blueprint, categories: nextCategories },
    newChannelId,
  };
}

export function updateChannel(
  blueprint: ServerBlueprint,
  categoryId: string,
  channelId: string,
  patch: Partial<BlueprintChannel>
): ServerBlueprint {
  return {
    ...blueprint,
    categories: blueprint.categories.map((cat) => {
      if (cat.id !== categoryId) return cat;
      return {
        ...cat,
        channels: cat.channels.map((ch) =>
          ch.id === channelId ? { ...ch, ...patch } : ch
        ),
      };
    }),
  };
}

export function deleteChannel(
  blueprint: ServerBlueprint,
  categoryId: string,
  channelId: string
): ServerBlueprint {
  return {
    ...blueprint,
    categories: blueprint.categories.map((cat) => {
      if (cat.id !== categoryId) return cat;
      return {
        ...cat,
        channels: cat.channels.filter((ch) => ch.id !== channelId),
      };
    }),
  };
}

export function upsertRole(blueprint: ServerBlueprint, role: BlueprintRole): ServerBlueprint {
  const exists = blueprint.roles.some((r) => r.id === role.id);
  const roles = exists
    ? blueprint.roles.map((r) => (r.id === role.id ? role : r))
    : [...blueprint.roles, role];
  return { ...blueprint, roles };
}

export function deleteRole(blueprint: ServerBlueprint, roleId: string): ServerBlueprint {
  return {
    ...blueprint,
    roles: blueprint.roles.filter((r) => r.id !== roleId),
  };
}
