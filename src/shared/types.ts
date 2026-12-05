export type BlueprintChannelType = 'text' | 'voice' | 'forum' | 'announcement' | 'stage';

export type VerificationLevelName = 'None' | 'Low' | 'Medium' | 'High' | 'VeryHigh';

export type DefaultNotificationsName = 'AllMessages' | 'OnlyMentions';

export type BuildMode = 'safe' | 'wipe';

export type UserTier = 'vip' | 'free';

export type BuildJobStatus =
  | 'queued'
  | 'snapshotting'
  | 'wiping'
  | 'building'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'rolling_back'
  | 'rolled_back';

export interface BlueprintRole {
  id: string;
  name: string;
  color: string; // #RRGGBB
  hoist: boolean;
  mentionable: boolean;
  permissions: string[]; // Official discord.js v14 PermissionFlagsBits keys
  description: string;
}

export interface BlueprintChannel {
  id: string;
  name: string;
  type: BlueprintChannelType;
  topic: string;
  nsfw: boolean;
  slowmodeSeconds: number;
  userLimit?: number;
  isPrivate: boolean;
  allowedRoles: string[]; // Role names granted ViewChannel when isPrivate=true
}

export interface BlueprintCategory {
  id: string;
  name: string;
  isPrivate: boolean;
  allowedRoles: string[];
  channels: BlueprintChannel[];
}

export interface BlueprintSettings {
  verificationLevel: VerificationLevelName;
  defaultMessageNotifications: DefaultNotificationsName;
  preferredLocale: string;
}

export interface BlueprintMessages {
  rulesChannelName: string;
  rulesTitle: string;
  rulesContent: string;
  welcomeChannelName: string;
  welcomeTitle: string;
  welcomeContent: string;
}

export interface ServerBlueprint {
  serverName: string;
  summary: string;
  themeColor: string;
  settings: BlueprintSettings;
  roles: BlueprintRole[];
  categories: BlueprintCategory[];
  messages: BlueprintMessages;
}

export interface DiscordGuildSummary {
  id: string;
  name: string;
  iconUrl: string | null;
  memberCount: number;
  botInstalled: boolean;
  botHighestRolePosition: number;
  permissions: string; // Discord bitfield string
  isDemo?: boolean;
}

export interface AuthSessionUser {
  id: string;
  username: string;
  globalName: string;
  avatarUrl: string | null;
  tier: UserTier;
  isDemo: boolean;
}

export interface GuildSnapshotRole {
  id: string;
  name: string;
  color: string;
  hoist: boolean;
  mentionable: boolean;
  position: number;
  permissions: string[];
}

export interface GuildSnapshotChannel {
  id: string;
  name: string;
  type: BlueprintChannelType | 'category';
  parentId: string | null;
  position: number;
  topic?: string;
}

export interface GuildSnapshot {
  snapshotId: string;
  guildId: string;
  guildName: string;
  capturedAt: string;
  mode: BuildMode;
  roles: GuildSnapshotRole[];
  channels: GuildSnapshotChannel[];
}

export interface BuildLogEntry {
  timestamp: string;
  level: 'info' | 'success' | 'warn' | 'error';
  step: string;
  detail: string;
  rateLimitDelayMs?: number;
}

export interface CreatedArtifacts {
  roleIds: string[];
  categoryIds: string[];
  channelIds: string[];
  messageIds: string[];
}

export interface BuildJob {
  id: string;
  guildId: string;
  guildName: string;
  requestedBy: string;
  tier: UserTier;
  priority: number; // 1 = VIP/Premium, 10 = Free/Standard
  mode: BuildMode;
  status: BuildJobStatus;
  progress: number; // 0..100
  currentStep: string;
  totalOperations: number;
  completedOperations: number;
  queuePosition: number; // 0 when active/finished, 1+ when queued
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  blueprint: ServerBlueprint;
  snapshot?: GuildSnapshot;
  createdArtifacts: CreatedArtifacts;
  logs: BuildLogEntry[];
  executionTarget: 'discord-live' | 'sandbox-engine';
}

export interface DraftRecord {
  id: string;
  guildId: string;
  prompt: string;
  blueprint: ServerBlueprint;
  createdAt: string;
  updatedAt: string;
}
