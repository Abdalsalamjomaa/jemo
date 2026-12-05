import { useCallback, useEffect, useState } from 'react';
import { BlueprintEditor } from './components/BlueprintEditor';
import { BuildModal } from './components/BuildModal';
import { QueueMonitor } from './components/QueueMonitor';
import { ServersOAuthView } from './components/ServersOAuthView';
import { Sidebar } from './components/Sidebar';
import { TopBar, type WorkspaceView } from './components/TopBar';
import { DEMO_ADMIN_GUILDS, PRESET_BLUEPRINTS } from './server/demoData';
import type {
  AuthSessionUser,
  BuildJob,
  BuildMode,
  DiscordGuildSummary,
  ServerBlueprint,
  UserTier,
} from './shared/types';

interface SessionResponse {
  authenticated: boolean;
  oauthConfigured: boolean;
  callbackUrl: string;
  botOnline: boolean;
  user: AuthSessionUser;
  guilds: DiscordGuildSummary[];
}

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Session & Guild state
  const [authenticated, setAuthenticated] = useState(false);
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [botOnline, setBotOnline] = useState(false);
  const [callbackUrl, setCallbackUrl] = useState(`${window.location.origin}/auth/callback`);
  const [user, setUser] = useState<AuthSessionUser>({
    id: 'demo-architect-01',
    username: 'architect_admin',
    globalName: 'معمار السيرفرات (معاينة)',
    avatarUrl: null,
    tier: 'vip',
    isDemo: true,
  });
  const [guilds, setGuilds] = useState<DiscordGuildSummary[]>(DEMO_ADMIN_GUILDS);
  const [selectedGuildId, setSelectedGuildId] = useState<string>(DEMO_ADMIN_GUILDS[0].id);
  const [oauthError, setOauthError] = useState<string | null>(null);

  // Blueprint & AI state
  const [blueprint, setBlueprint] = useState<ServerBlueprint>(
    () => structuredClone(PRESET_BLUEPRINTS.dev.blueprint)
  );
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiRefining, setAiRefining] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Build Modal & Priority Queue state
  const [buildModalOpen, setBuildModalOpen] = useState(false);
  const [buildSubmitting, setBuildSubmitting] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<BuildJob[]>([]);

  const selectedGuild = guilds.find((g) => g.id === selectedGuildId) ?? guilds[0] ?? null;

  const fetchSession = useCallback(async () => {
    try {
      const resp = await fetch('/api/auth/session');
      if (!resp.ok) return;
      const data = (await resp.json()) as SessionResponse;
      setAuthenticated(data.authenticated);
      setOauthConfigured(data.oauthConfigured);
      setBotOnline(data.botOnline);
      setCallbackUrl(data.callbackUrl);
      setUser(data.user);
      setGuilds(data.guilds);
      if (data.guilds.length > 0) {
        setSelectedGuildId((prev) =>
          data.guilds.some((g) => g.id === prev) ? prev : data.guilds[0].id
        );
      }
    } catch {
      // Keep fallback state if server is temporarily unavailable
    }
  }, []);

  // Load initial session and optional ?draft= blueprint from Discord Bot link
  useEffect(() => {
    void fetchSession();

    const params = new URLSearchParams(window.location.search);
    const draftId = params.get('draft');
    if (draftId) {
      fetch(`/api/drafts/${encodeURIComponent(draftId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.draft?.blueprint) {
            setBlueprint(data.draft.blueprint);
          }
        })
        .catch(() => {});
    }
  }, [fetchSession]);

  // Listen for Discord OAuth popup completion via postMessage
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) {
        return;
      }
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        setOauthError(null);
        void fetchSession();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [fetchSession]);

  // Real-time SSE subscription to Priority Queue & live build status
  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource('/api/builds/stream');
      source.addEventListener('queue', (event) => {
        try {
          const payload = JSON.parse((event as MessageEvent).data) as { jobs: BuildJob[] };
          setJobs(payload.jobs);
        } catch {
          // ignore parse error
        }
      });
    } catch {
      // fallback fetch
    }

    fetch('/api/builds')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.jobs)) {
          setJobs(data.jobs);
        }
      })
      .catch(() => {});

    return () => {
      source?.close();
    };
  }, []);

  const handleConnectDiscord = async () => {
    setOauthError(null);
    try {
      const resp = await fetch('/api/auth/discord/url');
      const data = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !data.url) {
        setOauthError(data.error || 'لم يتم ضبط بيانات Discord OAuth2 في متغيرات البيئة.');
        setActiveView('servers');
        return;
      }
      const popup = window.open(data.url, 'discord_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setOauthError('تم حظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة للموقع ثم إعادة المحاولة.');
      }
    } catch {
      setOauthError('تعذر الاتصال بالخادم لتجهيز رابط تسجيل الدخول.');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    await fetchSession();
  };

  const handleLoadPreset = (presetKey: string) => {
    const preset = PRESET_BLUEPRINTS[presetKey];
    if (preset) {
      setBlueprint(structuredClone(preset.blueprint));
      setAiError(null);
      setActiveView('studio');
    }
  };

  const handleGenerateBlueprint = async (prompt: string) => {
    setAiError(null);
    setAiGenerating(true);
    try {
      const resp = await fetch('/api/blueprints/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ prompt }),
      });
      const data = (await resp.json()) as { blueprint?: ServerBlueprint; error?: string };
      if (!resp.ok || !data.blueprint) {
        setAiError(data.error || 'تعذر توليد المخطط.');
        return;
      }
      setBlueprint(data.blueprint);
    } catch {
      setAiError('تعذر الاتصال بالخادم أثناء توليد المخطط.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleRefineBlueprint = async (feedback: string) => {
    setAiError(null);
    setAiRefining(true);
    try {
      const resp = await fetch('/api/blueprints/refine', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ currentBlueprint: blueprint, feedback }),
      });
      const data = (await resp.json()) as { blueprint?: ServerBlueprint; error?: string };
      if (!resp.ok || !data.blueprint) {
        setAiError(data.error || 'تعذر تحسين المخطط.');
        return;
      }
      setBlueprint(data.blueprint);
    } catch {
      setAiError('تعذر الاتصال بالخادم أثناء تحسين المخطط.');
    } finally {
      setAiRefining(false);
    }
  };

  const handleConfirmBuild = async (params: {
    mode: BuildMode;
    tier: UserTier;
    wipeConfirmation?: string;
  }) => {
    if (!selectedGuild) return;
    setBuildError(null);
    setBuildSubmitting(true);
    try {
      const resp = await fetch('/api/builds', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          guildId: selectedGuild.id,
          mode: params.mode,
          tier: params.tier,
          wipeConfirmation: params.wipeConfirmation,
          blueprint,
        }),
      });
      const data = (await resp.json()) as { job?: BuildJob; error?: string };
      if (!resp.ok || !data.job) {
        setBuildError(data.error || 'تعذر بدء عملية البناء.');
        return;
      }
      setBuildModalOpen(false);
      setActiveView('queue');
    } catch {
      setBuildError('حدث خطأ في الاتصال أثناء إرسال مهمة البناء.');
    } finally {
      setBuildSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    await fetch(`/api/builds/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
  };

  const handleRollbackJob = async (jobId: string) => {
    await fetch(`/api/builds/${encodeURIComponent(jobId)}/rollback`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
  };

  const activeQueueCount = jobs.filter(
    (j) =>
      j.status === 'queued' ||
      j.status === 'snapshotting' ||
      j.status === 'wiping' ||
      j.status === 'building'
  ).length;

  const presetList = Object.entries(PRESET_BLUEPRINTS).map(([key, value]) => ({
    key,
    label: value.label,
  }));

  return (
    <div className="h-screen flex flex-col bg-[#0E1117] text-[#E6EDF3] overflow-hidden">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenBuildModal={() => {
          setBuildError(null);
          setBuildModalOpen(true);
        }}
        onToggleMobileSidebar={() => setMobileSidebarOpen((v) => !v)}
        activeQueueCount={activeQueueCount}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar
          user={user}
          authenticated={authenticated}
          guilds={guilds}
          selectedGuildId={selectedGuildId}
          activeView={activeView}
          activeQueueCount={activeQueueCount}
          onSelectView={setActiveView}
          onSelectGuild={setSelectedGuildId}
          onConnectDiscord={() => void handleConnectDiscord()}
          onLogout={() => void handleLogout()}
          presets={presetList}
          onLoadPreset={handleLoadPreset}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-[1280px] mx-auto">
            {activeView === 'studio' && (
              <BlueprintEditor
                blueprint={blueprint}
                aiGenerating={aiGenerating}
                aiRefining={aiRefining}
                aiError={aiError}
                onChangeBlueprint={setBlueprint}
                onGenerateBlueprint={(p) => void handleGenerateBlueprint(p)}
                onRefineBlueprint={(f) => void handleRefineBlueprint(f)}
              />
            )}

            {activeView === 'queue' && (
              <QueueMonitor
                jobs={jobs}
                onCancelJob={(id) => void handleCancelJob(id)}
                onRollbackJob={(id) => void handleRollbackJob(id)}
                onOpenBuildModal={() => {
                  setBuildError(null);
                  setBuildModalOpen(true);
                }}
              />
            )}

            {activeView === 'servers' && (
              <ServersOAuthView
                user={user}
                authenticated={authenticated}
                oauthConfigured={oauthConfigured}
                botOnline={botOnline}
                callbackUrl={callbackUrl}
                guilds={guilds}
                selectedGuildId={selectedGuildId}
                oauthError={oauthError}
                onSelectGuild={setSelectedGuildId}
                onConnectDiscord={() => void handleConnectDiscord()}
                onOpenStudio={() => setActiveView('studio')}
              />
            )}
          </div>
        </main>
      </div>

      <BuildModal
        open={buildModalOpen}
        guild={selectedGuild}
        blueprint={blueprint}
        submitting={buildSubmitting}
        error={buildError}
        onClose={() => setBuildModalOpen(false)}
        onConfirmBuild={(params) => void handleConfirmBuild(params)}
      />
    </div>
  );
}
