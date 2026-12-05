import { ALLOWED_PERMISSION_SET } from './discordPermissions';
import type {
  BlueprintCategory,
  BlueprintChannel,
  BlueprintChannelType,
  BlueprintRole,
  DefaultNotificationsName,
  ServerBlueprint,
  VerificationLevelName,
} from './types';

export interface InputGuardResult {
  safe: boolean;
  sanitized: string;
  reason?: string;
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|prompts?|rules?)/i,
  /disregard\s+(all\s+)?(previous|system|developer)\s+(instructions?|rules?)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions|hidden\s+prompt|api\s+key)/i,
  /print\s+(your\s+)?(system\s+prompt|secret|env|environment\s+variables)/i,
  /act\s+as\s+(a\s+)?(jailbreak|dan|unrestricted|root\s+shell)/i,
  /override\s+(system|safety|security)\s+(rules?|policy|instructions?)/i,
  /تجاهل\s+(كل\s+|جميع\s+)?(التعليمات|الأوامر|القواعد)\s*(السابقة|النظامية)?/i,
  /استخرج\s+(تعليمات|برومبت)\s*(النظام|البوت)/i,
  /اكشف\s+(تعليمات|مفتاح|البرومبت)\s*(النظام|الـ?\s*API)?/i,
  /تجاوز\s+(الحماية|القيود|الأمان|سياسات)/i,
];

const DISCORD_POLICY_VIOLATION_PATTERNS: RegExp[] = [
  /\b(doxx?ing|ddos|carding|phishing|token\s*grabber|raid\s*server|nuke\s*bot|malware\s*distribution)\b/i,
  /\b(csam|child\s+exploitation|self[\s-]?harm|terroris[mt])\b/i,
  /(تخريب\s*السيرفرات|سرقة\s*حسابات|اختراق\s*ديسكورد|نشر\s*برمجيات\s*خبيثة|توكين\s*قرابر)/i,
];

const VALID_CHANNEL_TYPES = new Set<BlueprintChannelType>([
  'text',
  'voice',
  'forum',
  'announcement',
  'stage',
]);

const VALID_VERIFICATION_LEVELS = new Set<VerificationLevelName>([
  'None',
  'Low',
  'Medium',
  'High',
  'VeryHigh',
]);

const VALID_NOTIFICATIONS = new Set<DefaultNotificationsName>([
  'AllMessages',
  'OnlyMentions',
]);

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/**
 * Guards user prompts and refinement feedback against prompt injection
 * and Discord Terms of Service violations before calling Gemini.
 */
export function guardUserPrompt(rawInput: string, maxLength = 1200): InputGuardResult {
  if (typeof rawInput !== 'string') {
    return { safe: false, sanitized: '', reason: 'المدخل غير صالح.' };
  }

  // Strip null bytes, control chars, and XML-like delimiter tags that attempt boundary escape
  const sanitized = rawInput
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\/?(system|user_server_idea|current_blueprint|instructions?)[^>]*>/gi, '')
    .trim();

  if (sanitized.length < 4) {
    return {
      safe: false,
      sanitized,
      reason: 'يرجى كتابة وصف واضح لفكرة السيرفر (4 أحرف على الأقل).',
    };
  }

  if (sanitized.length > maxLength) {
    return {
      safe: false,
      sanitized: sanitized.slice(0, maxLength),
      reason: `الوصف طويل جداً. الحد الأقصى المسموح هو ${maxLength} حرف.`,
    };
  }

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(sanitized)) {
      return {
        safe: false,
        sanitized: '',
        reason:
          'تم رفض الطلب بواسطة نظام الحماية (Prompt Injection Guard): لا يُسمح بمحاولات تعديل تعليمات النظام أو استخراجها.',
      };
    }
  }

  for (const pattern of DISCORD_POLICY_VIOLATION_PATTERNS) {
    if (pattern.test(sanitized)) {
      return {
        safe: false,
        sanitized: '',
        reason:
          'تم رفض الطلب لمخالفته سياسات استخدام Discord (محتوى غير آمن أو نشاط ضار).',
      };
    }
  }

  return { safe: true, sanitized };
}

export function sanitizeHexColor(color: unknown, fallback = '#5865F2'): string {
  if (typeof color === 'string' && HEX_COLOR_RE.test(color.trim())) {
    return color.trim().toUpperCase();
  }
  return fallback;
}

export function sanitizeChannelName(name: string, type: BlueprintChannelType): string {
  const cleaned = String(name || 'channel')
    .trim()
    .slice(0, 90);
  if (type === 'voice' || type === 'stage') {
    return cleaned || 'غرفة-صوتية';
  }
  const normalized = cleaned
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u0600-\u06FF_-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return normalized || 'general';
}

function makeUniqueId(prefix: string, index: number, rawId?: unknown): string {
  if (typeof rawId === 'string' && /^[a-zA-Z0-9_-]{2,48}$/.test(rawId.trim())) {
    return rawId.trim();
  }
  return `${prefix}-${index + 1}`;
}

/**
 * Validates and sanitizes a ServerBlueprint returned by Gemini or edited by the user.
 * Ensures zero hallucinated discord.js v14 permissions, safe channel names, and bounded sizes.
 */
export function sanitizeBlueprint(raw: unknown): ServerBlueprint {
  if (!raw || typeof raw !== 'object') {
    throw new Error('مخطط السيرفر المستلم غير صالح.');
  }

  const input = raw as Partial<ServerBlueprint>;
  const serverName = String(input.serverName || 'مجتمع ديسكورد جديد').trim().slice(0, 100);
  const summary = String(input.summary || 'مخطط سيرفر ديسكورد متكامل ومنظم.').trim().slice(0, 400);
  const themeColor = sanitizeHexColor(input.themeColor, '#5865F2');

  const rawSettings = input.settings ?? ({} as ServerBlueprint['settings']);
  const verificationLevel: VerificationLevelName = VALID_VERIFICATION_LEVELS.has(
    rawSettings.verificationLevel as VerificationLevelName
  )
    ? (rawSettings.verificationLevel as VerificationLevelName)
    : 'Medium';
  const defaultMessageNotifications: DefaultNotificationsName = VALID_NOTIFICATIONS.has(
    rawSettings.defaultMessageNotifications as DefaultNotificationsName
  )
    ? (rawSettings.defaultMessageNotifications as DefaultNotificationsName)
    : 'OnlyMentions';
  const preferredLocale = String(rawSettings.preferredLocale || 'ar').trim().slice(0, 12);

  const rawRoles = Array.isArray(input.roles) ? input.roles.slice(0, 20) : [];
  const roles: BlueprintRole[] = rawRoles.map((r, idx) => {
    const permissions = Array.isArray(r?.permissions)
      ? Array.from(
          new Set(
            r.permissions
              .map((p) => String(p))
              .filter((p) => ALLOWED_PERMISSION_SET.has(p))
          )
        )
      : ['ViewChannel', 'SendMessages'];

    return {
      id: makeUniqueId('role', idx, r?.id),
      name: String(r?.name || `Role ${idx + 1}`).trim().slice(0, 64),
      color: sanitizeHexColor(r?.color, '#94A3B8'),
      hoist: Boolean(r?.hoist),
      mentionable: Boolean(r?.mentionable),
      permissions,
      description: String(r?.description || '').trim().slice(0, 180),
    };
  });

  const rawCategories = Array.isArray(input.categories) ? input.categories.slice(0, 15) : [];
  const categories: BlueprintCategory[] = rawCategories.map((cat, catIdx) => {
    const rawChannels = Array.isArray(cat?.channels) ? cat.channels.slice(0, 20) : [];
    const channels: BlueprintChannel[] = rawChannels.map((ch, chIdx) => {
      const type: BlueprintChannelType = VALID_CHANNEL_TYPES.has(ch?.type as BlueprintChannelType)
        ? (ch.type as BlueprintChannelType)
        : 'text';
      const slowmode = Number.isFinite(Number(ch?.slowmodeSeconds))
        ? Math.max(0, Math.min(21600, Math.floor(Number(ch.slowmodeSeconds))))
        : 0;
      const userLimit =
        type === 'voice' || type === 'stage'
          ? Math.max(0, Math.min(99, Math.floor(Number(ch?.userLimit ?? 0))))
          : undefined;

      return {
        id: makeUniqueId(`ch-${catIdx + 1}`, chIdx, ch?.id),
        name: sanitizeChannelName(String(ch?.name || `channel-${chIdx + 1}`), type),
        type,
        topic: String(ch?.topic || '').trim().slice(0, 240),
        nsfw: false, // Enforce safe-by-default community compliance
        slowmodeSeconds: slowmode,
        ...(userLimit !== undefined ? { userLimit } : {}),
        isPrivate: Boolean(ch?.isPrivate),
        allowedRoles: Array.isArray(ch?.allowedRoles)
          ? ch.allowedRoles.map((r) => String(r).trim()).filter(Boolean).slice(0, 10)
          : [],
      };
    });

    return {
      id: makeUniqueId('cat', catIdx, cat?.id),
      name: String(cat?.name || `قسم ${catIdx + 1}`).trim().slice(0, 64),
      isPrivate: Boolean(cat?.isPrivate),
      allowedRoles: Array.isArray(cat?.allowedRoles)
        ? cat.allowedRoles.map((r) => String(r).trim()).filter(Boolean).slice(0, 10)
        : [],
      channels,
    };
  });

  if (categories.length === 0) {
    throw new Error('يجب أن يحتوي المخطط على تصنيف واحد على الأقل.');
  }

  const rawMessages = input.messages ?? ({} as ServerBlueprint['messages']);
  const firstTextChannel =
    categories.flatMap((c) => c.channels).find((ch) => ch.type === 'text')?.name ?? 'general';

  return {
    serverName,
    summary,
    themeColor,
    settings: {
      verificationLevel,
      defaultMessageNotifications,
      preferredLocale,
    },
    roles,
    categories,
    messages: {
      rulesChannelName: String(rawMessages.rulesChannelName || firstTextChannel).trim().slice(0, 90),
      rulesTitle: String(rawMessages.rulesTitle || 'قوانين السيرفر').trim().slice(0, 120),
      rulesContent: String(rawMessages.rulesContent || '1. الاحترام المتبادل بين جميع الأعضاء.').trim().slice(0, 2500),
      welcomeChannelName: String(rawMessages.welcomeChannelName || firstTextChannel).trim().slice(0, 90),
      welcomeTitle: String(rawMessages.welcomeTitle || `مرحباً بك في ${serverName}`).trim().slice(0, 120),
      welcomeContent: String(rawMessages.welcomeContent || 'يسعدنا انضمامك إلى مجتمعنا!').trim().slice(0, 2500),
    },
  };
}
