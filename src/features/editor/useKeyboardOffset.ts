import { useEffect, useState } from 'react';

/**
 * Tracks mobile virtual keyboard height via window.visualViewport,
 * coalesced to one update per animation frame so the floating glass toolbar
 * tracks the keyboard smoothly without rubber-banding or layout thrashing.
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
    let lastOffset = -1;

    const measure = () => {
      rafId = null;
      const keyboardHeight = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      // Ignore tiny browser chrome height jitters (< 60px).
      const next = keyboardHeight > 60 ? Math.round(keyboardHeight) : 0;
      if (next !== lastOffset) {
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
    viewport.addEventListener('scroll', schedule);
    window.addEventListener('orientationchange', schedule);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      viewport.removeEventListener('resize', schedule);
      viewport.removeEventListener('scroll', schedule);
      window.removeEventListener('orientationchange', schedule);
    };
  }, [active]);

  return offset;
}
