import { Bookmark, MoreHorizontal } from 'lucide-react';

interface TopBarProps {
  centerTitle: string;
  centerSubtitle?: string;
  activeTab: 'home' | 'journal' | 'settings';
  onToday: () => void;
  onJournal: () => void;
  onSettings: () => void;
}

/**
 * Exact reference top bar:
 * [ Today ]   December 2026   [ ••• ] [ Sage Bookmark ]
 */
export function TopBar({
  centerTitle,
  centerSubtitle,
  activeTab,
  onToday,
  onJournal,
  onSettings,
}: TopBarProps) {
  return (
    <header className="flex flex-none items-center justify-between gap-2">
      <button
        type="button"
        onClick={onToday}
        aria-current={activeTab === 'home' ? 'page' : undefined}
        className="header-pill-btn ghost-btn flex h-11 min-h-[44px] min-w-[74px] items-center justify-center rounded-full px-4 font-medium"
        style={{
          fontSize: 'var(--text-sm)',
          color: activeTab === 'home' ? 'var(--ink)' : 'var(--muted)',
        }}
      >
        Today
      </button>

      <div className="min-w-0 flex-1 text-center">
        <span
          className="inline-flex flex-wrap items-baseline justify-center gap-x-1.5"
          style={{ fontSize: 'var(--text-base)', lineHeight: 1.2 }}
        >
          <span className="font-semibold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>
            {centerTitle}
          </span>
          {centerSubtitle && (
            <span className="font-normal" style={{ color: 'var(--muted)' }}>
              {centerSubtitle}
            </span>
          )}
        </span>
      </div>

      <div className="flex flex-none items-center gap-2">
        <button
          type="button"
          onClick={onSettings}
          aria-label="Settings"
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          className="header-pill-btn ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center rounded-full"
          style={{
            backgroundColor: activeTab === 'settings' ? 'var(--ink)' : 'var(--card)',
            color: activeTab === 'settings' ? 'var(--card)' : 'var(--ink)',
          }}
        >
          <MoreHorizontal size={19} strokeWidth={1.85} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onJournal}
          aria-label="Journal"
          aria-current={activeTab === 'journal' ? 'page' : undefined}
          className="sage-circle-btn ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center rounded-full"
          style={{
            backgroundColor: activeTab === 'journal' ? 'var(--sage)' : 'var(--card)',
            color: activeTab === 'journal' ? '#ffffff' : 'var(--sage)',
          }}
        >
          <Bookmark
            size={18}
            strokeWidth={1.9}
            fill="currentColor"
            aria-hidden="true"
          />
        </button>
      </div>
    </header>
  );
}
