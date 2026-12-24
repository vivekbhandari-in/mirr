import { memo } from 'react';
import { Plus } from 'lucide-react';

interface FloatingActionPillProps {
  onWrite: () => void;
  onDraw: () => void;
  hidden?: boolean;
}

/**
 * Signature frosted floating bottom pill (+ | blue squiggle)
 * matching the reference journal UI.
 */
export const FloatingActionPill = memo(function FloatingActionPill({
  onWrite,
  onDraw,
  hidden = false,
}: FloatingActionPillProps) {
  return (
    <div
      data-hidden={hidden}
      className="nav-shell glass-pill fixed left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full p-1.5"
      style={{
        bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <button
        type="button"
        onClick={onWrite}
        aria-label="Write today's page"
        title="Write (W)"
        className="ghost-btn flex h-12 min-h-[48px] w-14 min-w-[56px] items-center justify-center rounded-full border-0 bg-transparent"
        style={{ color: 'var(--ink)' }}
      >
        <Plus size={22} strokeWidth={1.85} aria-hidden="true" />
      </button>

      <span
        aria-hidden="true"
        className="h-5 w-px"
        style={{ backgroundColor: 'var(--line)' }}
      />

      <button
        type="button"
        onClick={onDraw}
        aria-label="Draw on today's page"
        title="Doodle"
        className="ghost-btn flex h-12 min-h-[48px] w-14 min-w-[56px] items-center justify-center rounded-full border-0 bg-transparent"
        style={{ color: 'var(--pen-blue)' }}
      >
        <svg
          width="24"
          height="16"
          viewBox="0 0 28 18"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 13.5C5.2 6.5 8 4 9.5 11.5C11 17 13.8 5.2 15.8 11.2C17.4 15.6 20 8.5 22 10.5C23.5 12 24.5 11 25.5 9.5"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
});
