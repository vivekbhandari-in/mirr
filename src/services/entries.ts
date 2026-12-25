import { assetId, binaryToDataUrl, dataUrlToBinary } from './assets';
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
 * Serialized per-date write queue ensures overlapping writes execute in strict
 * FIFO order without ever dropping fields or resurrecting deleted entries.
 *
 * Binary doodles and legacy ink overlays live in the Dexie v2 `assets` table
 * as Blobs so `entries` rows remain lightweight text metadata.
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

  async function hydrateEntryAssets(entry: JournalEntry): Promise<JournalEntry> {
    if (!entry.hasSketch && !entry.hasAnnotation && !entry.sketchDataUrl && !entry.annotationDataUrl) {
      return entry;
    }

    const result: JournalEntry = { ...entry };
    const assets = await database.assets.where('entryId').equals(entry.id).toArray();
    for (const asset of assets) {
      if (asset.kind === 'sketch' && !result.sketchDataUrl) {
        try {
          result.sketchDataUrl = binaryToDataUrl({ mime: asset.mime, bytes: asset.bytes });
          result.hasSketch = true;
        } catch {
          // Ignore corrupt asset read
        }
      } else if (asset.kind === 'annotation' && !result.annotationDataUrl) {
        try {
          result.annotationDataUrl = binaryToDataUrl({ mime: asset.mime, bytes: asset.bytes });
          result.hasAnnotation = true;
        } catch {
          // Ignore corrupt asset read
        }
      }
    }
    return result;
  }

  async function getEntryAssets(
    entryId: string,
  ): Promise<{ sketchDataUrl?: string; annotationDataUrl?: string }> {
    const assets = await database.assets.where('entryId').equals(entryId).toArray();
    let sketchDataUrl: string | undefined;
    let annotationDataUrl: string | undefined;
    for (const asset of assets) {
      try {
        const url = binaryToDataUrl({ mime: asset.mime, bytes: asset.bytes });
        if (asset.kind === 'sketch') sketchDataUrl = url;
        else if (asset.kind === 'annotation') annotationDataUrl = url;
      } catch {
        // Ignore unreadable binary asset
      }
    }
    return { sketchDataUrl, annotationDataUrl };
  }

  async function getEntryByDate(date: string): Promise<JournalEntry | undefined> {
    const row = await database.entries.where('date').equals(date).first();
    if (!row) return undefined;
    return hydrateEntryAssets(row);
  }

  /**
   * Returns lightweight entry metadata sorted newest-first without eagerly
   * loading binary image Blobs into memory (fast startup even with 500+ doodles).
   */
  async function getAllEntries(): Promise<JournalEntry[]> {
    const entries = await database.entries.toArray();
    return entries.sort((a, b) => b.date.localeCompare(a.date));
  }

  /**
   * Returns all entries fully hydrated with image data URLs (used for JSON export).
   */
  async function getAllEntriesWithAssets(): Promise<JournalEntry[]> {
    const entries = await getAllEntries();
    return Promise.all(entries.map((e) => hydrateEntryAssets(e)));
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

      const entryId = existing?.id ?? generateId();
      const now = Date.now();

      // Determine sketch Blob state
      let nextHasSketch = Boolean(existing?.hasSketch || existing?.sketchDataUrl);
      let hydratedSketch: string | undefined;
      let sketchOp: 'keep' | 'put' | 'delete' = 'keep';
      if (input.sketchDataUrl === null) {
        nextHasSketch = false;
        sketchOp = 'delete';
      } else if (typeof input.sketchDataUrl === 'string' && input.sketchDataUrl.length > 0) {
        nextHasSketch = true;
        hydratedSketch = input.sketchDataUrl;
        sketchOp = 'put';
      }

      // Determine annotation Blob state
      let nextHasAnnotation = Boolean(existing?.hasAnnotation || existing?.annotationDataUrl);
      let hydratedAnnotation: string | undefined;
      let annotationOp: 'keep' | 'put' | 'delete' = 'keep';
      if (input.annotationDataUrl === null) {
        nextHasAnnotation = false;
        annotationOp = 'delete';
      } else if (
        typeof input.annotationDataUrl === 'string' &&
        input.annotationDataUrl.length > 0
      ) {
        nextHasAnnotation = true;
        hydratedAnnotation = input.annotationDataUrl;
        annotationOp = 'put';
      }

      // Determine seal state
      let nextSealedUntil = existing?.sealedUntil;
      if (input.sealedUntil === null) {
        nextSealedUntil = undefined;
      } else if (typeof input.sealedUntil === 'string' && input.sealedUntil.length > 0) {
        nextSealedUntil = input.sealedUntil;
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

      const hasAnyAnnotation =
        nextHasAnnotation ||
        Boolean(nextBlockAnnotations && nextBlockAnnotations.length > 0);

      // Never store completely empty entries (no text, no sketch, no ink annotation).
      if (!hasText && !nextHasSketch && !hasAnyAnnotation) {
        await database.transaction('rw', database.entries, database.assets, async () => {
          if (existing) {
            await database.entries.delete(existing.id);
          }
          await database.assets.where('entryId').equals(entryId).delete();
        });
        return null;
      }

      const nextTags = input.tags !== undefined ? input.tags : existing?.tags;
      const nextSketchPosition =
        input.sketchPosition !== undefined
          ? input.sketchPosition
          : existing?.sketchPosition ?? 'top';

      // Store lightweight metadata ONLY inside `entries` (no inline Base64 bloat!)
      const dbRecord: JournalEntry = {
        id: entryId,
        date: input.date,
        content: input.content,
        promptId: input.promptId ?? existing?.promptId,
        tags: nextTags && nextTags.length > 0 ? nextTags : undefined,
        sealedUntil: nextSealedUntil,
        hasSketch: nextHasSketch || undefined,
        hasAnnotation: nextHasAnnotation || undefined,
        sketchPosition: nextSketchPosition,
        blockAnnotations: nextBlockAnnotations,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await database.transaction('rw', database.entries, database.assets, async () => {
        if (sketchOp === 'put' && hydratedSketch) {
          const binary = dataUrlToBinary(hydratedSketch);
          if (binary) {
            await database.assets.put({
              id: assetId(entryId, 'sketch'),
              entryId,
              date: input.date,
              kind: 'sketch',
              mime: binary.mime,
              bytes: binary.bytes,
              updatedAt: now,
            });
          }
        } else if (sketchOp === 'delete') {
          await database.assets.delete(assetId(entryId, 'sketch'));
        }

        if (annotationOp === 'put' && hydratedAnnotation) {
          const binary = dataUrlToBinary(hydratedAnnotation);
          if (binary) {
            await database.assets.put({
              id: assetId(entryId, 'annotation'),
              entryId,
              date: input.date,
              kind: 'annotation',
              mime: binary.mime,
              bytes: binary.bytes,
              updatedAt: now,
            });
          }
        } else if (annotationOp === 'delete') {
          await database.assets.delete(assetId(entryId, 'annotation'));
        }

        await database.entries.put(dbRecord);
      });

      return hydrateEntryAssets(dbRecord);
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
      await database.transaction('rw', database.entries, database.assets, async () => {
        const existing = await database.entries.where('date').equals(date).first();
        if (existing) {
          await database.assets.where('entryId').equals(existing.id).delete();
          await database.entries.delete(existing.id);
        }
      });
    });
  }

  async function clearAllEntries(): Promise<void> {
    await database.transaction('rw', database.entries, database.assets, async () => {
      await database.entries.clear();
      await database.assets.clear();
    });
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

    await database.transaction('rw', database.entries, database.assets, async () => {
      if (mode === 'replace') {
        await database.entries.clear();
        await database.assets.clear();
      }

      for (const item of incoming) {
        const existing =
          mode === 'replace'
            ? undefined
            : await database.entries.where('date').equals(item.date).first();

        if (existing && item.updatedAt <= existing.updatedAt) {
          skipped += 1;
          continue;
        }

        const entryId = existing?.id ?? item.id;
        const now = Date.now();
        const hasSketch = Boolean(item.sketchDataUrl || item.hasSketch);
        const hasAnnotation = Boolean(item.annotationDataUrl || item.hasAnnotation);

        if (item.sketchDataUrl) {
          const binary = dataUrlToBinary(item.sketchDataUrl);
          if (binary) {
            await database.assets.put({
              id: assetId(entryId, 'sketch'),
              entryId,
              date: item.date,
              kind: 'sketch',
              mime: binary.mime,
              bytes: binary.bytes,
              updatedAt: item.updatedAt || now,
            });
          }
        }
        if (item.annotationDataUrl) {
          const binary = dataUrlToBinary(item.annotationDataUrl);
          if (binary) {
            await database.assets.put({
              id: assetId(entryId, 'annotation'),
              entryId,
              date: item.date,
              kind: 'annotation',
              mime: binary.mime,
              bytes: binary.bytes,
              updatedAt: item.updatedAt || now,
            });
          }
        }

        const record: JournalEntry = {
          id: entryId,
          date: item.date,
          content: item.content,
          promptId: item.promptId,
          tags: item.tags,
          sealedUntil: item.sealedUntil,
          hasSketch: hasSketch || undefined,
          hasAnnotation: hasAnnotation || undefined,
          sketchPosition: item.sketchPosition ?? 'top',
          blockAnnotations: item.blockAnnotations,
          createdAt: existing ? Math.min(existing.createdAt, item.createdAt) : item.createdAt,
          updatedAt: item.updatedAt,
        };
        await database.entries.put(record);
        imported += 1;
      }
    });

    return { imported, skipped };
  }

  return {
    getEntryByDate,
    getEntryAssets,
    getAllEntries,
    getAllEntriesWithAssets,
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
