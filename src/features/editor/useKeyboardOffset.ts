import { useEffect, useState } from 'react';

/**
 * Tracks mobile virtual keyboard height via window.visualViewport.
 * Strictly ignores viewport scroll/rubber-band jitter when the keyboard is
 * closed, and suppresses tiny sub-20px browser chrome fluctuations so the
 * floating glass toolbar stays rock-solid static during normal page scrolling.
 */
export function useKeyboardOffset(active: boolean): number {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      setOffset(0);
      return;
    }

    const viewport = window.visualViewport;
    if (!viewport) {
      setOffset(0);
      return;
    }

    let rafId: number | null = null;
    let lastOffset = 0;

    const measure = () => {
      rafId = null;
      const rawShrink = Math.max(0, window.innerHeight - viewport.height);
      // Only compute offset when an actual software keyboard is open (> 120px).
      // During normal scrolling (no keyboard), ALWAYS stay locked at 0.
      if (rawShrink <= 120) {
        if (lastOffset !== 0) {
          lastOffset = 0;
          setOffset(0);
        }
        return;
      }

      const keyboardHeight = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      const next = Math.round(keyboardHeight);
      if (Math.abs(next - lastOffset) >= 20 || (next === 0 && lastOffset !== 0)) {
        lastOffset = next;
        setOffset(next);
      }
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    viewport.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      viewport.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
    };
  }, [active]);

  return offset;
}
