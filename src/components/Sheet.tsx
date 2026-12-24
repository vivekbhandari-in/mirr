import type { ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  label: string;
  zIndexClass?: string;
  centered?: boolean;
  maxWidthClass?: string;
  onBackdropClick?: () => void;
  children: ReactNode;
}

/**
 * Animated sheet with asymmetric enter/exit timing (transform & opacity only).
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
