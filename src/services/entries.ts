import { formatDisplayDate } from './date';
import {
  db,
  type BlockAnnotationRecord,
  type JournalEntry,
  type MirrDatabase,
} from './db';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mirr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface SaveEntryInput {
  date: string;
  content: string;
  promptId?: string;
  tags?: string[];
  sealedUntil?: string | null;
  sketchDataUrl?: string | null;
  sketchPosition?: 'top' | 'bottom';
  annotationDataUrl?: string | null;
  blockAnnotations?: BlockAnnotationRecord[] | null;
}

export function isEntrySealed(
  entry: Pick<JournalEntry, 'sealedUntil'> | undefined,
  todayKey: string,
): boolean {
  if (!entry?.sealedUntil) return false;
  return entry.sealedUntil > todayKey;
}

export function filterEntries(
  entries: readonly JournalEntry[],
  query: string,
  tag: string | null = null,
  todayKey?: string,
): JournalEntry[] {
  const trimmed = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (tag && !entry.tags?.includes(tag)) return false;
    if (!trimmed) return true;
    // Never expose sealed capsule content through search.
    const sealed = todayKey ? isEntrySealed(entry, todayKey) : false;
    if (!sealed && entry.content.toLowerCase().includes(trimmed)) return true;
    if (entry.date.includes(trimmed)) return true;
    return formatDisplayDate(entry.date).toLowerCase().includes(trimmed);
  });
}

/**
 * Serialized per-date write queue ensures an older async save or delete
 * can never overwrite or resurrect a newer one.
 */
export function createEntriesService(database: MirrDatabase = db) {
  const queues = new Map<string, Promise<unknown>>();

  function enqueue<T>(date: string, task: () => Promise<T>): Promise<T> {
    const previous = queues.get(date) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    queues.set(date, run);
    run.finally(() => {
      if (queues.get(date) === run) {
        queues.delete(date);
      }
    });
    return run;
  }

  async function getEntryByDate(date: string): Promise<JournalEntry | undefined> {
    return database.entries.where('date').equals(date).first();
  }

  async function getAllEntries(): Promise<JournalEntry[]> {
    const entries = await database.entries.toArray();
    return entries.sort((a, b) => b.date.localeCompare(a.date));
  }

  async function getLatestEntry(): Promise<JournalEntry | undefined> {
    const entries = await getAllEntries();
    return entries[0];
  }

  async function getEntryDatesSet(): Promise<Set<string>> {
    const keys = await database.entries.orderBy('date').uniqueKeys();
    return new Set(keys.map(String));
  }

  async function getMonthlyCount(yearMonth: string): Promise<number> {
    const entries = await database.entries.toArray();
    return entries.filter((entry) => entry.date.startsWith(yearMonth)).length;
  }

  async function saveEntry(input: SaveEntryInput): Promise<JournalEntry | null> {
    return enqueue(input.date, async () => {
      const existing = await database.entries
        .where('date')
        .equals(input.date)
        .first();

      let nextSealedUntil = existing?.sealedUntil;
      if (input.sealedUntil === null) {
        nextSealedUntil = undefined;
      } else if (typeof input.sealedUntil === 'string' && input.sealedUntil.length > 0) {
        nextSealedUntil = input.sealedUntil;
      }

      let nextSketchDataUrl = existing?.sketchDataUrl;
      if (input.sketchDataUrl === null) {
        nextSketchDataUrl = undefined;
      } else if (typeof input.sketchDataUrl === 'string' && input.sketchDataUrl.length > 0) {
        nextSketchDataUrl = input.sketchDataUrl;
      }

      let nextAnnotationDataUrl = existing?.annotationDataUrl;
      if (input.annotationDataUrl === null) {
        nextAnnotationDataUrl = undefined;
      } else if (
        typeof input.annotationDataUrl === 'string' &&
        input.annotationDataUrl.length > 0
      ) {
        nextAnnotationDataUrl = input.annotationDataUrl;
      }

      const hasText = input.content.trim().length > 0;
      let nextBlockAnnotations = existing?.blockAnnotations;
      if (!hasText || input.blockAnnotations === null) {
        nextBlockAnnotations = undefined;
      } else if (Array.isArray(input.blockAnnotations)) {
        const nonEmpty = input.blockAnnotations.filter(
          (rec) => rec.strokes.length > 0 && rec.textSnapshot.trim().length > 0,
        );
        nextBlockAnnotations = nonEmpty.length > 0 ? nonEmpty : undefined;
      }

      const hasSketch = Boolean(nextSketchDataUrl);
      const hasAnnotation =
        Boolean(nextAnnotationDataUrl) ||
        Boolean(nextBlockAnnotations && nextBlockAnnotations.length > 0);

      // Never store completely empty entries (no text, no sketch, no ink annotation).
      if (!hasText && !hasSketch && !hasAnnotation) {
        if (existing) {
          await database.entries.delete(existing.id);
        }
        return null;
      }

      const nextTags = input.tags !== undefined ? input.tags : existing?.tags;
      const nextSketchPosition =
        input.sketchPosition !== undefined
          ? input.sketchPosition
          : existing?.sketchPosition ?? 'top';

      const now = Date.now();
      const record: JournalEntry = {
        id: existing?.id ?? generateId(),
        date: input.date,
        content: input.content,
        promptId: input.promptId ?? existing?.promptId,
        tags: nextTags && nextTags.length > 0 ? nextTags : undefined,
        sealedUntil: nextSealedUntil,
        sketchDataUrl: nextSketchDataUrl,
        sketchPosition: nextSketchPosition,
        annotationDataUrl: nextAnnotationDataUrl,
        blockAnnotations: nextBlockAnnotations,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await database.entries.put(record);
      return record;
    });
  }

  async function unsealEntry(date: string): Promise<JournalEntry | null> {
    const existing = await getEntryByDate(date);
    if (!existing) return null;
    return saveEntry({
      date: existing.date,
      content: existing.content,
      promptId: existing.promptId,
      sealedUntil: null,
    });
  }

  async function deleteEntry(date: string): Promise<void> {
    return enqueue(date, async () => {
      const existing = await database.entries.where('date').equals(date).first();
      if (existing) {
        await database.entries.delete(existing.id);
      }
    });
  }

  async function clearAllEntries(): Promise<void> {
    await database.entries.clear();
  }

  async function searchEntries(
    query: string,
    todayKey?: string,
  ): Promise<JournalEntry[]> {
    const all = await getAllEntries();
    return filterEntries(all, query, null, todayKey);
  }

  async function importEntries(
    incoming: readonly JournalEntry[],
    mode: 'merge' | 'replace',
  ): Promise<{ imported: number; skipped: number }> {
    let imported = 0;
    let skipped = 0;

    await database.transaction('rw', database.entries, async () => {
      if (mode === 'replace') {
        await database.entries.clear();
        for (const item of incoming) {
          await database.entries.put({ ...item });
          imported += 1;
        }
        return;
      }

      for (const item of incoming) {
        const existing = await database.entries.where('date').equals(item.date).first();
        if (!existing) {
          await database.entries.put({ ...item });
          imported += 1;
        } else if (item.updatedAt > existing.updatedAt) {
          await database.entries.put({
            ...item,
            id: existing.id,
            createdAt: Math.min(existing.createdAt, item.createdAt),
          });
          imported += 1;
        } else {
          skipped += 1;
        }
      }
    });

    return { imported, skipped };
  }

  return {
    getEntryByDate,
    getAllEntries,
    getLatestEntry,
    getEntryDatesSet,
    getMonthlyCount,
    saveEntry,
    unsealEntry,
    deleteEntry,
    clearAllEntries,
    searchEntries,
    importEntries,
  };
}

export const entriesService = createEntriesService(db);
