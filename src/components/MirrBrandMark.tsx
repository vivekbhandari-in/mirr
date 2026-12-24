import { MirrLogo } from './MirrLogo';

interface MirrBrandMarkProps {
  logoSize?: number;
  showSublabel?: boolean;
  className?: string;
}

/**
 * Cohesive MIRR editorial brand lockup: pairs the adaptive book-mascot icon
 * with a refined Playfair Display serif wordmark and quiet micro-label so the
 * name belongs naturally to both the logo and the journal aesthetic.
 */
export function MirrBrandMark({
  logoSize = 44,
  showSublabel = true,
  className = '',
}: MirrBrandMarkProps) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <MirrLogo size={logoSize} />
      <span className="flex flex-col items-start justify-center text-left">
        <span
          className="font-serif-display tracking-[-0.02em]"
          style={{
            fontSize: '21px',
            lineHeight: 1.02,
            color: 'var(--ink)',
          }}
        >
          Mirr
        </span>
        {showSublabel && (
          <span
            className="font-medium uppercase tracking-[0.16em]"
            style={{
              fontSize: '9.5px',
              lineHeight: 1.15,
              color: 'var(--muted)',
              marginTop: '1px',
            }}
          >
            journal
          </span>
        )}
      </span>
    </span>
  );
}
