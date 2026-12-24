import { CalendarDays, ChevronLeft, CircleUserRound } from 'lucide-react';
import type { ReactNode } from 'react';

interface TopBarProps {
  centerContent?: ReactNode;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  leftMode?: 'calendar' | 'back';
  rightMode?: 'profile' | 'calendar' | 'none';
  leftActive?: boolean;
  rightActive?: boolean;
  onLeft?: () => void;
  onRight?: () => void;
}

/**
 * Symmetrical, aligned 3-slot top bar with custom slot support:
 * - Home:     [ MIRR Logo ]            [ Calendar ] [ Menu ]
 * - Journal:  [ Back ]     Journal     [ Profile ]
 * - Settings: [ Back ]     Settings    [ Calendar ]
 */
export function TopBar({
  centerContent,
  leftSlot,
  rightSlot,
  leftMode = 'calendar',
  rightMode = 'profile',
  leftActive = false,
  rightActive = false,
  onLeft,
  onRight,
}: TopBarProps) {
  return (
    <header className="grid w-full flex-none grid-cols-[minmax(44px,auto)_minmax(0,1fr)_minmax(44px,auto)] items-center gap-3">
      <div className="flex items-center justify-start">
        {leftSlot !== undefined ? (
          leftSlot
        ) : leftMode === 'back' ? (
          <button
            type="button"
            onClick={onLeft}
            aria-label="Back to Home"
            className="header-pill-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full"
          >
            <ChevronLeft size={19} strokeWidth={1.85} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onLeft}
            aria-label="Calendar"
            aria-current={leftActive ? 'page' : undefined}
            className="header-pill-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full"
            style={{
              backgroundColor: leftActive ? 'var(--sage)' : 'var(--card)',
              color: leftActive ? '#ffffff' : 'var(--sage)',
            }}
          >
            <CalendarDays size={18} strokeWidth={1.85} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex min-w-0 flex-col items-center justify-center text-center">
        {centerContent}
      </div>

      <div className="flex items-center justify-end gap-2">
        {rightSlot !== undefined ? (
          rightSlot
        ) : rightMode === 'none' ? (
          <span aria-hidden="true" />
        ) : rightMode === 'calendar' ? (
          <button
            type="button"
            onClick={onRight}
            aria-label="Calendar"
            aria-current={rightActive ? 'page' : undefined}
            className="header-pill-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full"
            style={{
              backgroundColor: rightActive ? 'var(--sage)' : 'var(--card)',
              color: rightActive ? '#ffffff' : 'var(--sage)',
            }}
          >
            <CalendarDays size={18} strokeWidth={1.85} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onRight}
            aria-label="Profile"
            aria-current={rightActive ? 'page' : undefined}
            className="header-pill-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full"
            style={{
              backgroundColor: rightActive ? 'var(--ink)' : 'var(--card)',
              color: rightActive ? 'var(--card)' : 'var(--ink)',
            }}
          >
            <CircleUserRound size={19} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
      </div>
    </header>
  );
}
