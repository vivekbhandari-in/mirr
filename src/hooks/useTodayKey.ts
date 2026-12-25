import { useEffect, useState } from 'react';
import { getTodayKey } from '../services/date';

/**
 * Returns the current local calendar date key (YYYY-MM-DD) and automatically
 * updates across midnight, tab focus, and visibility resume so long-running
 * PWAs never stay stuck on yesterday.
 */
export function useTodayKey(): string {
  const [todayKey, setTodayKey] = useState<string>(() => getTodayKey());

  useEffect(() => {
    let timerId: number | null = null;

    const refresh = () => {
      const next = getTodayKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };

    const scheduleMidnightTick = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
        0,
      );
      const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
      timerId = window.setTimeout(() => {
        refresh();
        scheduleMidnightTick();
      }, delay);
    };

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        refresh();
        scheduleMidnightTick();
      }
    };

    scheduleMidnightTick();
    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    return () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, []);

  return todayKey;
}
