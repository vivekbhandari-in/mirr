import { useEffect, useRef, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  label: string;
  zIndexClass?: string;
  centered?: boolean;
  maxWidthClass?: string;
  onBackdropClick?: () => void;
  children: ReactNode;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/**
 * Animated sheet with asymmetric enter/exit timing (transform & opacity only),
 * focus trapping when open, and focus restoration to the trigger on close.
 * - Mobile: full-screen edge-to-edge paper sheet rising from bottom.
 * - Tablet/Desktop (md+): centered floating paper sheet with subtle scale.
 */
export function Sheet({
  open,
  label,
  zIndexClass = 'z-30',
  centered = false,
  maxWidthClass = 'md:max-w-[720px]',
  onBackdropClick,
  children,
}: SheetProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) {
        previousFocusRef.current = active;
      }
      return;
    }

    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prev && prev.isConnected) {
      prev.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 ${zIndexClass} flex items-end justify-center md:items-center md:p-6 ${
        open ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <div
        aria-hidden="true"
        onClick={open ? onBackdropClick : undefined}
        className="sheet-backdrop fixed inset-0 hidden md:block"
        style={{
          backgroundColor: 'var(--scrim)',
          opacity: open ? 1 : 0,
        }}
      />
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        inert={!open}
        data-open={open}
        className={`sheet-panel relative flex h-full w-full flex-col gap-3 overflow-hidden px-5 pt-4 pb-6 md:w-full md:rounded-[28px] md:border md:px-8 md:py-7 ${maxWidthClass} ${
          centered
            ? 'justify-center overflow-y-auto md:h-auto md:max-h-[88dvh]'
            : 'md:h-[min(680px,86dvh)]'
        }`}
        style={{
          backgroundColor: 'var(--card)',
          borderColor: 'var(--glass-border)',
          boxShadow: 'var(--shadow-nav)',
          paddingTop: 'max(16px, env(safe-area-inset-top, 0px))',
          paddingBottom: 'max(20px, env(safe-area-inset-bottom, 0px))',
        }}
      >
        {children}
      </section>
    </div>
  );
}
