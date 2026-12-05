import { Menu, Play } from 'lucide-react';

export type WorkspaceView = 'studio' | 'queue' | 'servers';

interface TopBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onOpenBuildModal: () => void;
  onToggleMobileSidebar: () => void;
  activeQueueCount: number;
}

export function TopBar({
  activeView,
  onSelectView,
  onOpenBuildModal,
  onToggleMobileSidebar,
  activeQueueCount,
}: TopBarProps) {
  const navItems: Array<{ id: WorkspaceView; label: string }> = [
    { id: 'studio', label: 'المحرر المرئي' },
    { id: 'queue', label: activeQueueCount > 0 ? `طابور التنفيذ (${activeQueueCount})` : 'طابور التنفيذ' },
    { id: 'servers', label: 'السيرفرات والربط' },
  ];

  return (
    <header className="h-14 border-b border-[#272E3F] bg-[#141821] px-4 lg:px-6 flex items-center justify-between gap-6 shrink-0">
      {/* Zone 1: Brand Title */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          aria-label="فتح قائمة السيرفرات"
          className="lg:hidden p-2 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#1E2534] transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onSelectView('studio')}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#5865F2] rounded"
        >
          معمار ديسكورد
        </button>
      </div>

      {/* Zone 2: Clean Text Navigation Links (Desktop / Tablet) */}
      <nav aria-label="التنقل الرئيسي" className="hidden md:flex items-center gap-6 lg:gap-8">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`relative py-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#5865F2] ${
                isActive ? 'text-white' : 'text-[#94A3B8] hover:text-[#E6EDF3]'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#5865F2]" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenBuildModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5865F2]"
        >
          <Play className="w-4 h-4 fill-current" aria-hidden="true" />
          <span>بدء البناء</span>
        </button>
      </div>
    </header>
  );
}
