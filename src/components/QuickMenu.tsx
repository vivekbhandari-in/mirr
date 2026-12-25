import {
  CalendarDays,
  Download,
  LayoutGrid,
  Monitor,
  Moon,
  PenLine,
  PenTool,
  RefreshCw,
  Settings,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ThemePreference } from '../services/db';

interface QuickMenuProps {
  theme: ThemePreference;
  isInstalled: boolean;
  onWriteToday: () => void;
  onDrawToday: () => void;
  onOpenCalendar: () => void;
  onOpenSettings: () => void;
  onChangeTheme: (theme: ThemePreference) => void;
  onInstallApp?: () => void;
  onUpdateApp?: () => void;
}

const THEME_OPTIONS: readonly { id: ThemePreference; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'system', label: 'Auto', icon: Monitor },
  { id: 'dark', label: 'Dark', icon: Moon },
];

/**
 * Top-right navbar button that opens a minimized frosted-glass popover window
 * listing all MIRR features with origin-aware motion (right top).
 */
export function QuickMenu({
  theme,
  isInstalled,
  onWriteToday,
  onDrawToday,
  onOpenCalendar,
  onOpenSettings,
  onChangeTheme,
  onInstallApp,
  onUpdateApp,
}: QuickMenuProps) {
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (hostRef.current && !hostRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const runAction = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={hostRef} className="relative flex-none">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Menu"
        aria-haspopup="menu"
        aria-expanded={open}
        className="header-pill-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full"
        style={{
          backgroundColor: open ? 'var(--ink)' : 'var(--card)',
          color: open ? 'var(--card)' : 'var(--ink)',
        }}
      >
        <LayoutGrid size={18} strokeWidth={1.85} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="All features"
          className="menu-popover absolute top-[calc(100%+10px)] right-0 z-50 flex w-[256px] flex-col gap-1.5 rounded-[20px] p-2 text-left"
        >
          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onWriteToday)}
              className="ghost-btn flex h-11 min-h-[44px] w-full items-center gap-3 rounded-[14px] border-0 bg-transparent px-3 text-left"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
            >
              <PenLine size={16} strokeWidth={1.85} aria-hidden="true" style={{ color: 'var(--ink)' }} />
              <span className="font-medium">Write today</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onDrawToday)}
              className="ghost-btn flex h-11 min-h-[44px] w-full items-center gap-3 rounded-[14px] border-0 bg-transparent px-3 text-left"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
            >
              <PenTool size={16} strokeWidth={1.85} aria-hidden="true" style={{ color: 'var(--pen-blue)' }} />
              <span className="font-medium">Doodle</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onOpenCalendar)}
              className="ghost-btn flex h-11 min-h-[44px] w-full items-center gap-3 rounded-[14px] border-0 bg-transparent px-3 text-left"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
            >
              <CalendarDays size={16} strokeWidth={1.85} aria-hidden="true" style={{ color: 'var(--sage)' }} />
              <span className="font-medium">Calendar &amp; journal</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onOpenSettings)}
              className="ghost-btn flex h-11 min-h-[44px] w-full items-center gap-3 rounded-[14px] border-0 bg-transparent px-3 text-left"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
            >
              <Settings size={16} strokeWidth={1.85} aria-hidden="true" style={{ color: 'var(--muted)' }} />
              <span className="font-medium">Settings &amp; backup</span>
            </button>

            {!isInstalled && onInstallApp && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAction(onInstallApp)}
                className="ghost-btn flex h-11 min-h-[44px] w-full items-center gap-3 rounded-[14px] border-0 bg-transparent px-3 text-left"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
              >
                <Download size={16} strokeWidth={1.85} aria-hidden="true" style={{ color: 'var(--sage)' }} />
                <span className="font-medium">Download app</span>
              </button>
            )}

            {onUpdateApp && (
              <button
                type="button"
                role="menuitem"
                onClick={() => runAction(onUpdateApp)}
                className="ghost-btn flex h-11 min-h-[44px] w-full items-center gap-3 rounded-[14px] border-0 bg-transparent px-3 text-left"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
              >
                <RefreshCw size={15} strokeWidth={1.85} aria-hidden="true" style={{ color: 'var(--pen-blue)' }} />
                <span className="font-medium">Update app</span>
              </button>
            )}
          </div>

          <div className="my-0.5 h-px w-full" style={{ backgroundColor: 'var(--line)' }} />

          <div
            role="group"
            aria-label="Theme"
            className="grid grid-cols-3 gap-1 rounded-[14px] p-1"
            style={{ backgroundColor: 'var(--card-subtle)' }}
          >
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => onChangeTheme(opt.id)}
                  className="flex h-8 min-h-[32px] min-w-0 items-center justify-center gap-1 rounded-[10px] border-0 px-1.5 font-medium"
                  style={{
                    fontSize: '12px',
                    backgroundColor: active ? 'var(--card)' : 'transparent',
                    color: active ? 'var(--ink)' : 'var(--muted)',
                    boxShadow: active ? 'var(--shadow-soft)' : 'none',
                  }}
                >
                  <Icon size={13} strokeWidth={1.9} aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <p
            className="px-2 pt-0.5 pb-1 text-center"
            style={{ fontSize: '11px', color: 'var(--muted)' }}
          >
            Local-first · No account
          </p>
        </div>
      )}
    </div>
  );
}
