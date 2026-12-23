import { BookOpen, Home, Settings, type LucideIcon } from 'lucide-react';
import { TABS, type TabId } from '../app/routes';

const TAB_ICONS: Record<TabId, LucideIcon> = {
  home: Home,
  journal: BookOpen,
  settings: Settings,
};

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  hidden?: boolean;
}

export function BottomNav({ activeTab, onSelect, hidden = false }: BottomNavProps) {
  const activeIndex = TABS.findIndex((tab) => tab.id === activeTab);
  const safeIndex = activeIndex >= 0 ? activeIndex : 0;

  return (
    <nav
      aria-label="Primary navigation"
      className="nav-shell fixed right-6 left-6 z-20 mx-auto flex max-w-[392px] rounded-full border p-1.5 md:max-w-[360px]"
      style={{
        bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
        backgroundColor: 'var(--card)',
        borderColor: 'var(--line)',
        boxShadow: 'var(--shadow-nav)',
        transform: hidden ? 'translateY(160%)' : 'translateY(0)',
      }}
    >
      <span
        aria-hidden="true"
        data-testid="nav-active-pill"
        className="nav-pill pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 rounded-full"
        style={{
          width: `calc((100% - 12px) / ${TABS.length})`,
          backgroundColor: 'var(--ink)',
          transform: `translateX(${safeIndex * 100}%)`,
        }}
      />
      {TABS.map((tab) => {
        const Icon = TAB_ICONS[tab.id];
        const isActive = tab.id === activeTab;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className="relative z-10 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full border-0 bg-transparent px-2 py-1.5"
            style={{
              fontSize: 'var(--text-sm)',
              lineHeight: 1.2,
              fontWeight: isActive ? 500 : 400,
              color: isActive ? 'var(--bg)' : 'var(--muted)',
            }}
          >
            <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
