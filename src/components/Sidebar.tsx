import { LogIn, LogOut, ShieldCheck, X } from 'lucide-react';
import type { AuthSessionUser, DiscordGuildSummary } from '../shared/types';
import type { WorkspaceView } from './TopBar';

interface SidebarProps {
  user: AuthSessionUser;
  authenticated: boolean;
  guilds: DiscordGuildSummary[];
  selectedGuildId: string;
  activeView: WorkspaceView;
  activeQueueCount: number;
  onSelectView: (view: WorkspaceView) => void;
  onSelectGuild: (guildId: string) => void;
  onConnectDiscord: () => void;
  onLogout: () => void;
  presets: Array<{ key: string; label: string }>;
  onLoadPreset: (presetKey: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  user,
  authenticated,
  guilds,
  selectedGuildId,
  activeView,
  activeQueueCount,
  onSelectView,
  onSelectGuild,
  onConnectDiscord,
  onLogout,
  presets,
  onLoadPreset,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const mobileNavItems: Array<{ id: WorkspaceView; label: string }> = [
    { id: 'studio', label: 'المحرر المرئي' },
    { id: 'queue', label: activeQueueCount > 0 ? `طابور التنفيذ (${activeQueueCount})` : 'طابور التنفيذ' },
    { id: 'servers', label: 'السيرفرات والربط' },
  ];

  const sidebarBody = (
    <aside
      aria-label="السيرفرات والقوالب"
      className="w-72 lg:w-64 bg-[#141821] border-l border-[#272E3F] flex flex-col h-full shrink-0"
    >
      {/* Account Block */}
      <div className="p-4 border-b border-[#272E3F]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{user.globalName}</p>
            <p className="text-xs text-[#94A3B8] truncate flex items-center gap-1.5 mt-0.5">
              <span dir="ltr" className="font-mono">
                @{user.username}
              </span>
              <span aria-hidden="true">·</span>
              <span>{authenticated ? 'Discord OAuth2' : 'وضع المعاينة'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="إغلاق القائمة الجانبية"
            className="lg:hidden p-1.5 text-[#94A3B8] hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {authenticated ? (
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#CBD5E1] bg-[#1A1F2B] hover:bg-[#232A3B] border border-[#272E3F] rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>تسجيل الخروج</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onConnectDiscord}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#232A3B] hover:bg-[#2D364D] border border-[#343E57] rounded-lg transition-colors whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>تسجيل الدخول بـ Discord</span>
          </button>
        )}
      </div>

      {/* Mobile Navigation (visible when TopBar nav collapses on < md) */}
      <nav aria-label="التنقل على الجوال" className="md:hidden p-3 border-b border-[#272E3F] space-y-1">
        {mobileNavItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full text-right px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive ? 'bg-[#5865F2] text-white' : 'text-[#CBD5E1] hover:bg-[#1A1F2B]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Admin Guilds List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-xs font-semibold text-[#94A3B8]">سيرفراتك (Administrator)</h2>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">{guilds.length}</span>
          </div>

          {guilds.length === 0 ? (
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              لا توجد سيرفرات تملك فيها صلاحية Administrator في هذا الحساب.
            </p>
          ) : (
            <div className="space-y-1">
              {guilds.map((guild) => {
                const isSelected = guild.id === selectedGuildId;
                return (
                  <button
                    key={guild.id}
                    type="button"
                    onClick={() => {
                      onSelectGuild(guild.id);
                      onCloseMobile();
                    }}
                    className={`w-full text-right px-3 py-2.5 rounded-lg transition-colors border ${
                      isSelected
                        ? 'bg-[#1D2436] border-[#5865F2]/60 text-white'
                        : 'bg-transparent border-transparent text-[#CBD5E1] hover:bg-[#1A1F2B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">{guild.name}</span>
                      {guild.botInstalled && (
                        <ShieldCheck
                          className="w-3.5 h-3.5 text-[#22C55E] shrink-0"
                          aria-label="البوت مضاف للسيرفر"
                        />
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#8B98B0] tabular-nums">
                      <span>{guild.memberCount.toLocaleString('en-US')} عضو</span>
                      <span aria-hidden="true">·</span>
                      <span>{guild.botInstalled ? 'البوت متصل' : 'بانتظار الدعوة'}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Starter Presets */}
        <div className="pt-4 border-t border-[#272E3F]">
          <h2 className="text-xs font-semibold text-[#94A3B8] mb-2.5">قوالب جاهزة للبداية السريعة</h2>
          <div className="space-y-1">
            {presets.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => {
                  onLoadPreset(preset.key);
                  onCloseMobile();
                }}
                className="w-full text-right px-3 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-white hover:bg-[#1A1F2B] transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-full">{sidebarBody}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10 h-full">{sidebarBody}</div>
          <button
            type="button"
            aria-label="إغلاق الخلفية"
            onClick={onCloseMobile}
            className="flex-1 bg-black/60"
          />
        </div>
      )}
    </>
  );
}
