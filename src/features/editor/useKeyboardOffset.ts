import { useEffect, useState } from 'react';

/**
 * Tracks mobile virtual keyboard height via window.visualViewport so the
 * floating liquid-glass editor toolbar hugs the top of the software keyboard
 * cleanly on iOS Safari and Android Chrome (GPU-only translateY offset).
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

    const update = () => {
      const keyboardHeight = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      // Ignore tiny browser toolbar height jitters (< 60px).
      setOffset(keyboardHeight > 60 ? Math.round(keyboardHeight) : 0);
    };

    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    window.addEventListener('orientationchange', update);

    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [active]);

  return offset;
}
