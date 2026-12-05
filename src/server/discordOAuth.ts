import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { hasAdministratorPermission } from '../shared/discordPermissions';
import type { AuthSessionUser, DiscordGuildSummary } from '../shared/types';
import { DEMO_ADMIN_GUILDS } from './demoData';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const SESSION_COOKIE_NAME = 'discord_architect_sid';

interface OAuthStateEntry {
  createdAt: number;
  redirectUri: string;
}

export interface SessionRecord {
  id: string;
  user: AuthSessionUser;
  guilds: DiscordGuildSummary[];
  createdAt: number;
}

const pendingStates = new Map<string, OAuthStateEntry>();
const sessions = new Map<string, SessionRecord>();

export function isDiscordOAuthConfigured(): boolean {
  return Boolean(
    process.env.DISCORD_CLIENT_ID &&
      process.env.DISCORD_CLIENT_ID !== 'YOUR_DISCORD_CLIENT_ID' &&
      process.env.DISCORD_CLIENT_SECRET &&
      process.env.DISCORD_CLIENT_SECRET !== 'YOUR_DISCORD_CLIENT_SECRET'
  );
}

export function getAppBaseUrl(): string {
  const envUrl = process.env.APP_URL;
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getDiscordCallbackUrl(): string {
  return `${getAppBaseUrl()}/auth/callback`;
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

export function getSessionFromRequest(req: Request): SessionRecord | null {
  const cookies = parseCookieHeader(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (!sid) return null;
  return sessions.get(sid) ?? null;
}

export function createDiscordAuthorizeUrl(): { url: string; callbackUrl: string } {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId || clientId === 'YOUR_DISCORD_CLIENT_ID') {
    throw new Error('لم يتم ضبط DISCORD_CLIENT_ID و DISCORD_CLIENT_SECRET في متغيرات البيئة بعد.');
  }

  // Prune expired OAuth state entries (>10 minutes)
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (now - v.createdAt > 10 * 60 * 1000) {
      pendingStates.delete(k);
    }
  }

  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = getDiscordCallbackUrl();
  pendingStates.set(state, { createdAt: now, redirectUri });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify guilds',
    state,
    prompt: 'consent',
  });

  return {
    url: `https://discord.com/oauth2/authorize?${params.toString()}`,
    callbackUrl: redirectUri,
  };
}

export function setSessionCookie(res: Response, sessionId: string): void {
  const isHttps = getAppBaseUrl().startsWith('https://');
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=86400',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSession(req: Request, res: Response): void {
  const cookies = parseCookieHeader(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (sid) {
    sessions.delete(sid);
  }
  const isHttps = getAppBaseUrl().startsWith('https://');
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export async function handleDiscordOAuthCallback(
  code: string,
  state: string
): Promise<SessionRecord> {
  const savedState = pendingStates.get(state);
  if (!savedState) {
    throw new Error('حالة التحقق (OAuth State) غير صالحة أو منتهية الصلاحية.');
  }
  pendingStates.delete(state);

  const clientId = process.env.DISCORD_CLIENT_ID!;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET!;

  const tokenResp = await fetch(`${DISCORD_API_BASE}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: savedState.redirectUri,
    }),
  });

  if (!tokenResp.ok) {
    throw new Error(`فشل تبادل رمز Discord OAuth2 (${tokenResp.status}).`);
  }

  const tokenData = (await tokenResp.json()) as { access_token: string };
  const authHeaders = { Authorization: `Bearer ${tokenData.access_token}` };

  const [userResp, guildsResp] = await Promise.all([
    fetch(`${DISCORD_API_BASE}/users/@me`, { headers: authHeaders }),
    fetch(`${DISCORD_API_BASE}/users/@me/guilds`, { headers: authHeaders }),
  ]);

  if (!userResp.ok || !guildsResp.ok) {
    throw new Error('تعذر جلب بيانات المستخدم أو السيرفرات من Discord API.');
  }

  const rawUser = (await userResp.json()) as {
    id: string;
    username: string;
    global_name?: string;
    avatar?: string | null;
  };
  const rawGuilds = (await guildsResp.json()) as Array<{
    id: string;
    name: string;
    icon?: string | null;
    permissions: string;
    approximate_member_count?: number;
  }>;

  // Strictly filter for guilds where the authenticated user has Administrator (0x8)
  const adminGuilds: DiscordGuildSummary[] = rawGuilds
    .filter((g) => hasAdministratorPermission(g.permissions))
    .map((g) => ({
      id: g.id,
      name: g.name,
      iconUrl: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128` : null,
      memberCount: g.approximate_member_count ?? 0,
      botInstalled: false,
      botHighestRolePosition: 0,
      permissions: g.permissions,
    }));

  const sid = crypto.randomBytes(24).toString('hex');
  const record: SessionRecord = {
    id: sid,
    user: {
      id: rawUser.id,
      username: rawUser.username,
      globalName: rawUser.global_name || rawUser.username,
      avatarUrl: rawUser.avatar
        ? `https://cdn.discordapp.com/avatars/${rawUser.id}/${rawUser.avatar}.png?size=128`
        : null,
      tier: 'free',
      isDemo: false,
    },
    guilds: adminGuilds,
    createdAt: Date.now(),
  };

  sessions.set(sid, record);
  return record;
}

export function getDemoSession(): { user: AuthSessionUser; guilds: DiscordGuildSummary[] } {
  return {
    user: {
      id: 'demo-architect-01',
      username: 'architect_admin',
      globalName: 'معمار السيرفرات (معاينة)',
      avatarUrl: null,
      tier: 'vip',
      isDemo: true,
    },
    guilds: DEMO_ADMIN_GUILDS,
  };
}
