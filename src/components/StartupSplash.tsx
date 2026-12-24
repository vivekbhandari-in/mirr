import { useEffect, useState } from 'react';
import { MirrLogo } from './MirrLogo';

interface StartupSplashProps {
  onDone: () => void;
}

const SPLASH_HOLD_MS = 1120;
const SPLASH_EXIT_MS = 320;

/**
 * Minimal, Apple/Linear-grade startup motion graphic:
 * - Soft ambient glow breathes behind the open-book mascot
 * - One delicate hairline ring expands gently like ink settling on paper
 * - Mascot rises cleanly into place above a fine center-out horizon line
 * - "Mirr" reveals upward with a subtle glass sheen (zero overlapping clone)
 * - "A quiet page, every day." sits tightly right beneath "Mirr"
 * - Tap anywhere to skip immediately
 */
export function StartupSplash({ onDone }: StartupSplashProps) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const exitTimer = window.setTimeout(() => {
      setLeaving(true);
    }, SPLASH_HOLD_MS);

    const doneTimer = window.setTimeout(() => {
      onDone();
    }, SPLASH_HOLD_MS + SPLASH_EXIT_MS);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  const skipNow = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onDone, SPLASH_EXIT_MS);
  };

  return (
    <div
      role="status"
      aria-label="Opening MIRR"
      data-leaving={leaving}
      onClick={skipNow}
      className="splash-shell fixed inset-0 z-[90] flex cursor-pointer flex-col items-center justify-center overflow-hidden px-6 text-center select-none"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      {/* Subtle ambient paper glow */}
      <span
        aria-hidden="true"
        className="splash-ambient pointer-events-none absolute h-[300px] w-[300px] rounded-full"
      />

      <div className="relative flex flex-col items-center">
        {/* Single refined expanding mirror ring */}
        <span
          aria-hidden="true"
          className="splash-halo pointer-events-none absolute top-1 h-[84px] w-[84px] rounded-full border"
          style={{ borderColor: 'var(--line)' }}
        />

        <div className="splash-logo-in relative z-10">
          <MirrLogo size={88} />
        </div>

        {/* Fine center-out horizon crease */}
        <span
          aria-hidden="true"
          className="splash-hairline mt-3 block h-px w-20"
          style={{ backgroundColor: 'var(--line)' }}
        />

        {/* Crisp unified brand lockup: title + tagline tightly grouped */}
        <div className="mt-3 flex flex-col items-center gap-1">
          <span className="greet-mask">
            <span
              className="greet-word splash-word-sheen font-serif-display tracking-[-0.025em]"
              style={{
                fontSize: '34px',
                lineHeight: 1.08,
              }}
            >
              Mirr
            </span>
          </span>

          <p
            className="splash-tagline font-medium tracking-[0.02em]"
            style={{
              fontSize: 'var(--text-sm)',
              color: 'var(--muted)',
              lineHeight: 1.35,
            }}
          >
            A quiet page, every day.
          </p>
        </div>
      </div>
    </div>
  );
}
