import { Check, Copy, ExternalLink, LogIn, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { AuthSessionUser, DiscordGuildSummary } from '../shared/types';

interface ServersOAuthViewProps {
  user: AuthSessionUser;
  authenticated: boolean;
  oauthConfigured: boolean;
  botOnline: boolean;
  callbackUrl: string;
  guilds: DiscordGuildSummary[];
  selectedGuildId: string;
  oauthError: string | null;
  onSelectGuild: (guildId: string) => void;
  onConnectDiscord: () => void;
  onOpenStudio: () => void;
}

export function ServersOAuthView({
  user,
  authenticated,
  oauthConfigured,
  botOnline,
  callbackUrl,
  guilds,
  selectedGuildId,
  oauthError,
  onSelectGuild,
  onConnectDiscord,
  onOpenStudio,
}: ServersOAuthViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyCallback = async () => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#272E3F]">
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
          السيرفرات وربط Discord OAuth2
        </h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          يتم تصفية السيرفرات تلقائياً لعرض السيرفرات التي تملك فيها صلاحية Administrator فقط، مع التحقق من ترتيب رتبة البوت
        </p>
      </div>

      {/* OAuth & Portal Configuration Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 border border-[#272E3F] rounded-lg bg-[#141821] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">حالة حساب Discord</h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {authenticated
                  ? `متصل بحساب ${user.globalName} (@${user.username})`
                  : 'أنت تستخدم حالياً سيرفرات وضع المعاينة الآمن؛ اربط حساب Discord للتحكم بسيرفراتك الحقيقية.'}
              </p>
            </div>

            {!authenticated && (
              <button
                type="button"
                onClick={onConnectDiscord}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>ربط حساب Discord (OAuth2)</span>
              </button>
            )}
          </div>

          {oauthError && (
            <div
              role="alert"
              className="p-3 rounded-md bg-[#2A1619] border border-[#DC2626] text-xs text-[#FCA5A5]"
            >
              {oauthError}
            </div>
          )}

          <div className="pt-3 border-t border-[#272E3F] space-y-2 text-xs text-[#CBD5E1]">
            <div className="flex items-center justify-between">
              <span className="text-[#8B98B0]">حالة إعداد Discord OAuth2 في الخادم</span>
              <span className="font-mono">
                {oauthConfigured ? 'مفعّل (جاهز للربط)' : 'بانتظار DISCORD_CLIENT_ID و SECRET'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#8B98B0]">حالة اتصال بوت discord.js v14</span>
              <span className="font-mono">
                {botOnline ? 'متصل (Live Guild Execution)' : 'وضع المحاكاة (Sandbox Engine)'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#8B98B0]">نطاق الصلاحيات المطلوبة (OAuth Scopes)</span>
              <span className="font-mono" dir="ltr">
                identify guilds
              </span>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 border border-[#272E3F] rounded-lg bg-[#141821] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">رابط Redirect URI للـ Developer Portal</h2>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            أضف هذا الرابط حرفياً داخل <span className="font-mono text-[#E6EDF3]">OAuth2 &gt; Redirects</span> في لوحة مطوري ديسكورد:
          </p>

          <div className="flex items-center gap-2">
            <code
              dir="ltr"
              className="flex-1 px-3 py-2 rounded-md bg-[#0E1117] border border-[#272E3F] text-xs font-mono text-[#CBD5E1] truncate"
            >
              {callbackUrl}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyCallback()}
              aria-label="نسخ رابط Redirect URI"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#232A3B] hover:bg-[#2D364D] text-xs font-medium text-white shrink-0 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
            </button>
          </div>

          <a
            href="https://discord.com/developers/applications"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-[#818CF8] hover:text-[#A5B4FC] pt-1"
          >
            <span>فتح Discord Developer Portal</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </section>
      </div>

      {/* Admin Guilds Table */}
      <section className="border border-[#272E3F] rounded-lg bg-[#141821] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#272E3F] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">السيرفرات المؤهلة (صلاحية Administrator)</h2>
          <span className="text-xs font-mono text-[#8B98B0] tabular-nums">{guilds.length} سيرفرات</span>
        </div>

        <div className="divide-y divide-[#202636]">
          {guilds.map((guild) => {
            const isSelected = guild.id === selectedGuildId;
            return (
              <div
                key={guild.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#181D29] transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{guild.name}</span>
                    {guild.botInstalled && (
                      <ShieldCheck className="w-4 h-4 text-[#22C55E]" aria-label="البوت مضاف" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B98B0] tabular-nums">
                    <span className="font-mono">ID: {guild.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{guild.memberCount.toLocaleString('en-US')} عضو</span>
                    <span aria-hidden="true">·</span>
                    <span>ترتيب رتبة البوت: #{guild.botHighestRolePosition}</span>
                    <span aria-hidden="true">·</span>
                    <span>{guild.botInstalled ? 'جاهز للتنفيذ' : 'يتطلب دعوة البوت'}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectGuild(guild.id);
                      onOpenStudio();
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#5865F2] text-white'
                        : 'bg-[#232A3B] hover:bg-[#2D364D] text-[#E6EDF3]'
                    }`}
                  >
                    {isSelected ? 'السيرفر النشط · فتح المحرر' : 'اختيار وفتح المحرر'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
