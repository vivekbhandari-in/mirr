import { formatDisplayDate } from './date';
import { db, type JournalEntry, type MirrDatabase } from './db';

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
}

/**
 * Serialized per-date write queue ensures an older async save or delete
 * can never overwrite or resurrect a newer one.
 */
export function createEntriesService(database: MirrDatabase = db) {
  const queues = new Map<string, Promise<unknown>>();
  const versions = new Map<string, number>();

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
    const version = (versions.get(input.date) ?? 0) + 1;
    versions.set(input.date, version);

    return enqueue(input.date, async () => {
      // If a newer save/delete was issued while waiting, skip this stale write.
      if (versions.get(input.date) !== version) {
        return getEntryByDate(input.date).then((entry) => entry ?? null);
      }

      const existing = await database.entries
        .where('date')
        .equals(input.date)
        .first();

      // Never store empty or whitespace-only entries.
      if (input.content.trim().length === 0) {
        if (existing) {
          await database.entries.delete(existing.id);
        }
        return null;
      }

      const now = Date.now();
      const record: JournalEntry = {
        id: existing?.id ?? generateId(),
        date: input.date,
        content: input.content,
        promptId: input.promptId ?? existing?.promptId,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await database.entries.put(record);
      return record;
    });
  }

  async function deleteEntry(date: string): Promise<void> {
    const version = (versions.get(date) ?? 0) + 1;
    versions.set(date, version);

    return enqueue(date, async () => {
      const existing = await database.entries.where('date').equals(date).first();
      if (existing) {
        await database.entries.delete(existing.id);
      }
    });
  }

  async function clearAllEntries(): Promise<void> {
    versions.clear();
    await database.entries.clear();
  }

  async function searchEntries(query: string): Promise<JournalEntry[]> {
    const all = await getAllEntries();
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return all;

    return all.filter((entry) => {
      if (entry.content.toLowerCase().includes(trimmed)) return true;
      if (entry.date.includes(trimmed)) return true;
      return formatDisplayDate(entry.date).toLowerCase().includes(trimmed);
    });
  }

  return {
    getEntryByDate,
    getAllEntries,
    getLatestEntry,
    getEntryDatesSet,
    getMonthlyCount,
    saveEntry,
    deleteEntry,
    clearAllEntries,
    searchEntries,
  };
}

export const entriesService = createEntriesService(db);
