import { fromDateKey } from './date';
import type { JournalEntry } from './db';
import { isEntrySealed } from './entries';

export interface EchoItem {
  label: string;
  entry: JournalEntry;
}

function dayDiff(fromKey: string, toKey: string): number {
  const fromMs = fromDateKey(fromKey).getTime();
  const toMs = fromDateKey(toKey).getTime();
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Finds a meaningful past unsealed entry to gently mirror back on Home:
 * 1 year ago → 1 month ago → 1 week ago → calm earlier entry fallback.
 */
export function findEchoEntry(
  entries: readonly JournalEntry[],
  todayKey: string,
): EchoItem | null {
  const past = entries.filter(
    (entry) =>
      entry.date < todayKey &&
      entry.content.trim().length > 0 &&
      !isEntrySealed(entry, todayKey),
  );
  if (past.length === 0) return null;

  const yearAgo = past.find((e) => {
    const diff = dayDiff(e.date, todayKey);
    return diff >= 363 && diff <= 367;
  });
  if (yearAgo) return { label: 'A year ago', entry: yearAgo };

  const monthAgo = past.find((e) => {
    const diff = dayDiff(e.date, todayKey);
    return diff >= 28 && diff <= 32;
  });
  if (monthAgo) return { label: 'A month ago', entry: monthAgo };

  const weekAgo = past.find((e) => {
    const diff = dayDiff(e.date, todayKey);
    return diff >= 6 && diff <= 8;
  });
  if (weekAgo) return { label: 'A week ago', entry: weekAgo };

  // Gently resurface an older page (deterministic per day) once user has 2+ past pages.
  if (past.length >= 2) {
    let seed = 0;
    for (let i = 0; i < todayKey.length; i += 1) {
      seed = (seed * 31 + todayKey.charCodeAt(i)) >>> 0;
    }
    const picked = past[seed % past.length];
    if (picked) {
      const diff = dayDiff(picked.date, todayKey);
      const label =
        diff === 1 ? 'Yesterday' : diff < 7 ? `${diff} days ago` : 'From an earlier page';
      return { label, entry: picked };
    }
  }

  return null;
}
