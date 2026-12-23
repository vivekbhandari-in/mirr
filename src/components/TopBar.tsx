import { CalendarDays, ChevronLeft, CircleUserRound } from 'lucide-react';
import type { ReactNode } from 'react';

interface TopBarProps {
  centerContent: ReactNode;
  leftMode?: 'calendar' | 'back';
  rightMode?: 'profile' | 'calendar' | 'none';
  leftActive?: boolean;
  rightActive?: boolean;
  onLeft?: () => void;
  onRight?: () => void;
}

/**
 * Symmetrical, aligned 3-slot top bar:
 * - Home:     [ Calendar ]   Hey, {name}   [ Profile ]
 * - Journal:  [ Back ]       Journal       [ Profile ]
 * - Settings: [ Back ]       Settings      [ Calendar ]
 */
export function TopBar({
  centerContent,
  leftMode = 'calendar',
  rightMode = 'profile',
  leftActive = false,
  rightActive = false,
  onLeft,
  onRight,
}: TopBarProps) {
  return (
    <header className="grid w-full flex-none grid-cols-[48px_minmax(0,1fr)_48px] items-center gap-2">
      {leftMode === 'back' ? (
        <button
          type="button"
          onClick={onLeft}
          aria-label="Back to Home"
          className="header-pill-btn ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center justify-self-start rounded-full"
        >
          <ChevronLeft size={20} strokeWidth={1.85} aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onLeft}
          aria-label="Calendar"
          aria-current={leftActive ? 'page' : undefined}
          className="header-pill-btn ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center justify-self-start rounded-full"
          style={{
            backgroundColor: leftActive ? 'var(--sage)' : 'var(--card)',
            color: leftActive ? '#ffffff' : 'var(--sage)',
          }}
        >
          <CalendarDays size={19} strokeWidth={1.85} aria-hidden="true" />
        </button>
      )}

      <div className="flex min-w-0 flex-col items-center justify-center text-center">
        {centerContent}
      </div>

      {rightMode === 'none' ? (
        <span aria-hidden="true" />
      ) : rightMode === 'calendar' ? (
        <button
          type="button"
          onClick={onRight}
          aria-label="Calendar"
          aria-current={rightActive ? 'page' : undefined}
          className="header-pill-btn ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center justify-self-end rounded-full"
          style={{
            backgroundColor: rightActive ? 'var(--sage)' : 'var(--card)',
            color: rightActive ? '#ffffff' : 'var(--sage)',
          }}
        >
          <CalendarDays size={19} strokeWidth={1.85} aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onRight}
          aria-label="Profile"
          aria-current={rightActive ? 'page' : undefined}
          className="header-pill-btn ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] items-center justify-center justify-self-end rounded-full"
          style={{
            backgroundColor: rightActive ? 'var(--ink)' : 'var(--card)',
            color: rightActive ? 'var(--card)' : 'var(--ink)',
          }}
        >
          <CircleUserRound size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
      )}
    </header>
  );
}
