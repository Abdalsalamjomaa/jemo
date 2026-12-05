import type { BlueprintChannelType } from './types';

export interface PermissionDefinition {
  key: string;
  labelAr: string;
  category: 'admin' | 'moderation' | 'text' | 'voice';
  dangerous?: boolean;
}

/**
 * Official discord.js v14 PermissionFlagsBits keys.
 * Only keys present here are accepted by the schema validator and server builder.
 */
export const DISCORD_V14_PERMISSIONS: PermissionDefinition[] = [
  { key: 'Administrator', labelAr: 'مدير كامل (Administrator)', category: 'admin', dangerous: true },
  { key: 'ManageGuild', labelAr: 'إدارة السيرفر', category: 'admin', dangerous: true },
  { key: 'ManageRoles', labelAr: 'إدارة الرتب', category: 'admin', dangerous: true },
  { key: 'ManageChannels', labelAr: 'إدارة القنوات', category: 'admin', dangerous: true },
  { key: 'ViewAuditLog', labelAr: 'عرض سجل التدقيق', category: 'admin' },
  { key: 'KickMembers', labelAr: 'طرد الأعضاء', category: 'moderation' },
  { key: 'BanMembers', labelAr: 'حظر الأعضاء', category: 'moderation', dangerous: true },
  { key: 'ModerateMembers', labelAr: 'إسكات مؤقت (Timeout)', category: 'moderation' },
  { key: 'ManageMessages', labelAr: 'إدارة الرسائل', category: 'moderation' },
  { key: 'ManageThreads', labelAr: 'إدارة الثريدات', category: 'moderation' },
  { key: 'ManageEvents', labelAr: 'إدارة الفعاليات', category: 'moderation' },
  { key: 'ViewChannel', labelAr: 'رؤية القنوات', category: 'text' },
  { key: 'SendMessages', labelAr: 'إرسال الرسائل', category: 'text' },
  { key: 'SendMessagesInThreads', labelAr: 'الكتابة في الثريدات', category: 'text' },
  { key: 'CreatePublicThreads', labelAr: 'إنشاء ثريدات عامة', category: 'text' },
  { key: 'EmbedLinks', labelAr: 'تضمين الروابط', category: 'text' },
  { key: 'AttachFiles', labelAr: 'إرفاق الملفات', category: 'text' },
  { key: 'AddReactions', labelAr: 'إضافة التفاعلات', category: 'text' },
  { key: 'ReadMessageHistory', labelAr: 'قراءة سجل الرسائل', category: 'text' },
  { key: 'MentionEveryone', labelAr: 'منشن @everyone', category: 'text', dangerous: true },
  { key: 'Connect', labelAr: 'الاتصال الصوتي', category: 'voice' },
  { key: 'Speak', labelAr: 'التحدث الصوتي', category: 'voice' },
  { key: 'Stream', labelAr: 'بث الشاشة والفيديو', category: 'voice' },
  { key: 'MuteMembers', labelAr: 'كتم الأعضاء صوتياً', category: 'voice' },
  { key: 'DeafenMembers', labelAr: 'إصمات الأعضاء', category: 'voice' },
  { key: 'MoveMembers', labelAr: 'نقل الأعضاء بين الرومات', category: 'voice' },
  { key: 'RequestToSpeak', labelAr: 'طلب التحدث (Stage)', category: 'voice' },
];

export const ALLOWED_PERMISSION_SET = new Set<string>(
  DISCORD_V14_PERMISSIONS.map((p) => p.key)
);

export const CHANNEL_TYPE_LABELS: Record<
  BlueprintChannelType,
  { ar: string; en: string; discordJsEnum: string }
> = {
  text: { ar: 'نصي', en: 'Text', discordJsEnum: 'ChannelType.GuildText' },
  voice: { ar: 'صوتي', en: 'Voice', discordJsEnum: 'ChannelType.GuildVoice' },
  forum: { ar: 'منتدى', en: 'Forum', discordJsEnum: 'ChannelType.GuildForum' },
  announcement: { ar: 'إعلانات', en: 'Announcement', discordJsEnum: 'ChannelType.GuildAnnouncement' },
  stage: { ar: 'مسرح', en: 'Stage', discordJsEnum: 'ChannelType.GuildStageVoice' },
};

export const ADMINISTRATOR_PERMISSION_BIT = 0x8n;

export function hasAdministratorPermission(permissionsBitfield: string | bigint): boolean {
  try {
    const bits = typeof permissionsBitfield === 'bigint' ? permissionsBitfield : BigInt(permissionsBitfield);
    return (bits & ADMINISTRATOR_PERMISSION_BIT) === ADMINISTRATOR_PERMISSION_BIT;
  } catch {
    return false;
  }
}
