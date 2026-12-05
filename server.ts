import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getActiveDiscordBot, startDiscordBot } from './src/bot/index';
import { PRESET_BLUEPRINTS } from './src/server/demoData';
import {
  clearSession,
  createDiscordAuthorizeUrl,
  getDemoSession,
  getDiscordCallbackUrl,
  getSessionFromRequest,
  handleDiscordOAuthCallback,
  isDiscordOAuthConfigured,
  setSessionCookie,
} from './src/server/discordOAuth';
import { getDraft, saveDraft, updateDraft } from './src/server/draftStore';
import { generateServerBlueprint, refineServerBlueprint } from './src/server/geminiService';
import { buildQueueManager } from './src/server/queueManager';
import { hasAdministratorPermission } from './src/shared/discordPermissions';
import { sanitizeBlueprint } from './src/shared/security';
import type { BuildJob, BuildMode, UserTier } from './src/shared/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

/**
 * Lightweight CSRF guard for state-mutating API routes.
 * Requires either matching Host/Origin or explicit X-Requested-With header.
 */
function csrfCheck(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const xrw = req.headers['x-requested-with'];

  if (xrw === 'XMLHttpRequest') {
    next();
    return;
  }

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }

  // Allow same-origin server fetches without Origin header
  if (!origin) {
    next();
    return;
  }

  res.status(403).json({ error: 'طلب غير مصرح به (Origin mismatch).' });
}

// ============================================================================
// 1. Auth & Discord OAuth2 Routes
// ============================================================================

app.get('/api/auth/session', (req: Request, res: Response) => {
  const realSession = getSessionFromRequest(req);
  const botClient = getActiveDiscordBot();

  if (realSession) {
    const enrichedGuilds = realSession.guilds.map((g) => {
      const botGuild = botClient?.guilds.cache.get(g.id);
      return {
        ...g,
        botInstalled: Boolean(botGuild),
        botHighestRolePosition: botGuild?.members.me?.roles.highest.position ?? g.botHighestRolePosition,
        memberCount: botGuild?.memberCount ?? g.memberCount,
      };
    });
    res.json({
      authenticated: true,
      oauthConfigured: isDiscordOAuthConfigured(),
      callbackUrl: getDiscordCallbackUrl(),
      botOnline: Boolean(botClient?.isReady()),
      user: realSession.user,
      guilds: enrichedGuilds,
    });
    return;
  }

  const demo = getDemoSession();
  res.json({
    authenticated: false,
    oauthConfigured: isDiscordOAuthConfigured(),
    callbackUrl: getDiscordCallbackUrl(),
    botOnline: Boolean(botClient?.isReady()),
    user: demo.user,
    guilds: demo.guilds,
  });
});

app.get('/api/auth/discord/url', (_req: Request, res: Response) => {
  try {
    const result = createDiscordAuthorizeUrl();
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'تعذر تجهيز رابط Discord OAuth2.';
    res.status(400).json({ error: message, callbackUrl: getDiscordCallbackUrl() });
  }
});

app.post('/api/auth/logout', csrfCheck, (req: Request, res: Response) => {
  clearSession(req, res);
  res.json({ ok: true });
});

async function oauthCallbackHandler(req: Request, res: Response): Promise<void> {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';

  if (!code || !state) {
    res.status(400).send(`<!doctype html><html lang="ar" dir="rtl"><body style="font-family:sans-serif;background:#0E1117;color:#E6EDF3;padding:32px;"><h2>تعذر تسجيل الدخول عبر Discord</h2><p>معلمات المصادقة غير مكتملة.</p></body></html>`);
    return;
  }

  try {
    const session = await handleDiscordOAuthCallback(code, state);
    setSessionCookie(res, session.id);

    res.send(`<!doctype html>
<html lang="ar" dir="rtl">
  <head><meta charset="utf-8" /><title>تم تسجيل الدخول</title></head>
  <body style="font-family:sans-serif;background:#0E1117;color:#E6EDF3;padding:32px;text-align:center;">
    <p>تم ربط حساب Discord بنجاح. ستُغلق هذه النافذة تلقائياً...</p>
    <script>
      if (window.opener) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
        window.close();
      } else {
        window.location.href = '/';
      }
    </script>
  </body>
</html>`);
  } catch (err: unknown) {
    const safeMsg = err instanceof Error ? err.message.replace(/[<>&"]/g, '') : 'فشل التحقق من Discord OAuth2.';
    res.status(400).send(`<!doctype html><html lang="ar" dir="rtl"><body style="font-family:sans-serif;background:#0E1117;color:#E6EDF3;padding:32px;"><h2>خطأ في تسجيل الدخول</h2><p>${safeMsg}</p></body></html>`);
  }
}

app.get(['/auth/callback', '/auth/callback/'], (req, res) => {
  void oauthCallbackHandler(req, res);
});

// ============================================================================
// 2. Presets, Drafts & Gemini AI Blueprint Routes
// ============================================================================

app.get('/api/presets', (_req: Request, res: Response) => {
  res.json({ presets: PRESET_BLUEPRINTS });
});

app.get('/api/drafts/:id', (req: Request, res: Response) => {
  const draft = getDraft(req.params.id);
  if (!draft) {
    res.status(404).json({ error: 'لم يتم العثور على المسودة المطلوبة.' });
    return;
  }
  res.json({ draft });
});

app.post('/api/drafts', csrfCheck, (req: Request, res: Response) => {
  try {
    const { guildId, prompt, blueprint } = req.body ?? {};
    const sanitized = sanitizeBlueprint(blueprint);
    const draft = saveDraft(String(guildId || 'demo'), String(prompt || ''), sanitized);
    res.status(201).json({ draft });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'بيانات غير صالحة.' });
  }
});

app.put('/api/drafts/:id', csrfCheck, (req: Request, res: Response) => {
  try {
    const sanitized = sanitizeBlueprint(req.body?.blueprint);
    const updated = updateDraft(req.params.id, sanitized);
    if (!updated) {
      res.status(404).json({ error: 'لم يتم العثور على المسودة.' });
      return;
    }
    res.json({ draft: updated });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'مخطط غير صالح.' });
  }
});

app.post('/api/blueprints/generate', csrfCheck, async (req: Request, res: Response) => {
  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : '';
    const blueprint = await generateServerBlueprint(prompt);
    res.json({ blueprint });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number; status?: number })?.statusCode || (err as { status?: number })?.status || 500;
    const message = err instanceof Error ? err.message : 'تعذر توليد المخطط عبر Gemini.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

app.post('/api/blueprints/refine', csrfCheck, async (req: Request, res: Response) => {
  try {
    const { currentBlueprint, feedback } = req.body ?? {};
    const blueprint = await refineServerBlueprint(currentBlueprint, String(feedback || ''));
    res.json({ blueprint });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number; status?: number })?.statusCode || (err as { status?: number })?.status || 500;
    const message = err instanceof Error ? err.message : 'تعذر تحسين المخطط عبر Gemini.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

// ============================================================================
// 3. Priority Queue, Live SSE Stream, Snapshots & Rollback Routes
// ============================================================================

app.get('/api/builds', (_req: Request, res: Response) => {
  res.json({ jobs: buildQueueManager.listJobs() });
});

app.get('/api/builds/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (eventName: string, data: unknown) => {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendEvent('queue', { jobs: buildQueueManager.listJobs() });

  const onQueueChanged = (jobs: BuildJob[]) => {
    sendEvent('queue', { jobs });
  };

  buildQueueManager.on('queue:changed', onQueueChanged);

  const heartbeat = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    buildQueueManager.off('queue:changed', onQueueChanged);
  });
});

app.post('/api/builds', csrfCheck, (req: Request, res: Response) => {
  try {
    const { guildId, mode, tier, blueprint, wipeConfirmation } = req.body ?? {};

    const realSession = getSessionFromRequest(req);
    const activeGuilds = realSession ? realSession.guilds : getDemoSession().guilds;
    const activeUser = realSession ? realSession.user : getDemoSession().user;

    const targetGuild = activeGuilds.find((g) => g.id === String(guildId));
    if (!targetGuild) {
      res.status(403).json({ error: 'لا تملك صلاحية الوصول إلى هذا السيرفر.' });
      return;
    }

    if (!hasAdministratorPermission(targetGuild.permissions)) {
      res.status(403).json({ error: 'تحتاج إلى صلاحية Administrator داخل هذا السيرفر لتنفيذ البناء.' });
      return;
    }

    const buildMode: BuildMode = mode === 'wipe' ? 'wipe' : 'safe';
    if (buildMode === 'wipe') {
      const expected = targetGuild.name.trim();
      const provided = typeof wipeConfirmation === 'string' ? wipeConfirmation.trim() : '';
      if (!provided || provided !== expected) {
        res.status(400).json({
          error: `يتطلب وضع Wipe Mode تأكيداً مزدوجاً بكتابة اسم السيرفر بالضبط: "${expected}"`,
        });
        return;
      }
    }

    const sanitizedBlueprint = sanitizeBlueprint(blueprint);
    const requestedTier: UserTier = tier === 'vip' ? 'vip' : 'free';

    const job = buildQueueManager.enqueue({
      guildId: targetGuild.id,
      guildName: targetGuild.name,
      requestedBy: activeUser.globalName,
      tier: requestedTier,
      mode: buildMode,
      blueprint: sanitizedBlueprint,
    });

    res.status(201).json({ job });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر بدء عملية البناء.' });
  }
});

app.post('/api/builds/:id/cancel', csrfCheck, (req: Request, res: Response) => {
  const updated = buildQueueManager.cancelJob(req.params.id);
  if (!updated) {
    res.status(404).json({ error: 'لم يتم العثور على مهمة البناء.' });
    return;
  }
  res.json({ job: updated });
});

app.post('/api/builds/:id/rollback', csrfCheck, async (req: Request, res: Response) => {
  try {
    const updated = await buildQueueManager.rollbackJob(req.params.id);
    res.json({ job: updated });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'فشل تنفيذ التراجع.' });
  }
});

// ============================================================================
// 4. Vite Dev Middleware / Production Static Serving
// ============================================================================

async function startServer(): Promise<void> {
  if (process.env.ENABLE_DISCORD_BOT === 'true') {
    try {
      await startDiscordBot();
    } catch (err) {
      console.error('[Discord Bot] Failed to start bot:', err);
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.info(`[Server] Discord AI Server Architect running on http://localhost:${PORT}`);
  });
}

void startServer();
