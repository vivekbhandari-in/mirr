import Dexie, { type Table } from 'dexie';
import { assetId, dataUrlToBinary } from './assets';

export type ThemePreference = 'system' | 'light' | 'dark';
export type AssetKind = 'sketch' | 'annotation';

export interface NormalizedPoint {
  x: number; // 0..1 relative to the anchored block's text box width
  y: number; // 0..1 relative to the anchored block's text box height
}

export interface BlockInkStroke {
  id: string;
  tool: 'pen' | 'highlighter';
  color: string;
  width: number;
  alpha: number;
  points: NormalizedPoint[];
}

export interface BlockAnnotationRecord {
  blockIndex: number; // 0-based line index in entry.content
  textSnapshot: string; // trimmed line text for resilient matching & empty-line pruning
  strokes: BlockInkStroke[];
}

export interface EntryAsset {
  id: string; // `${entryId}:${kind}`
  entryId: string;
  date: string; // YYYY-MM-DD
  kind: AssetKind;
  mime: string;
  bytes: ArrayBuffer;
  updatedAt: number;
}

export interface JournalEntry {
  id: string;
  date: string; // YYYY-MM-DD (local calendar date)
  content: string;
  promptId?: string;
  tags?: string[]; // Optional lightweight category tags (e.g. Work, Health)
  sealedUntil?: string; // YYYY-MM-DD (optional Time Capsule seal date)
  hasSketch?: boolean; // True when binary sketch Blob exists in `assets` table
  hasAnnotation?: boolean; // True when legacy annotation Blob exists in `assets` table
  sketchDataUrl?: string; // Hydrated lazily from `assets` (legacy inline field migrated on v2 upgrade)
  sketchPosition?: 'top' | 'bottom'; // Position of doodle relative to written text
  annotationDataUrl?: string; // Hydrated lazily from `assets` (legacy inline field migrated on v2 upgrade)
  blockAnnotations?: BlockAnnotationRecord[]; // Text-anchored vector highlights & circles
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  id: string;
  preferredName: string;
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM (24-hour local time)
  theme: ThemePreference;
  hasSeenWelcome: boolean;
  installPromptDismissed: boolean;
  paperGrainEnabled: boolean;
  privacyVeilEnabled: boolean;
  passcodeHash: string | null;
}

export const DEFAULT_SETTINGS_ID = 'default';

export const DEFAULT_SETTINGS: Settings = {
  id: DEFAULT_SETTINGS_ID,
  preferredName: '',
  reminderEnabled: false,
  reminderTime: '20:00',
  theme: 'system',
  hasSeenWelcome: false,
  installPromptDismissed: false,
  paperGrainEnabled: true,
  privacyVeilEnabled: true,
  passcodeHash: null,
};

export class MirrDatabase extends Dexie {
  entries!: Table<JournalEntry, string>;
  settings!: Table<Settings, string>;
  assets!: Table<EntryAsset, string>;

  constructor(name = 'mirr-db') {
    super(name);
    this.version(1).stores({
      entries: 'id, &date, updatedAt',
      settings: 'id',
    });
    this.version(2)
      .stores({
        entries: 'id, &date, updatedAt',
        settings: 'id',
        assets: 'id, entryId, date, kind, [entryId+kind]',
      })
      .upgrade(async (tx) => {
        const entriesTable = tx.table<JournalEntry, string>('entries');
        const assetsTable = tx.table<EntryAsset, string>('assets');
        const all = await entriesTable.toArray();
        const now = Date.now();

        for (const entry of all) {
          let changed = false;
          const next: JournalEntry = { ...entry };

          if (typeof entry.sketchDataUrl === 'string' && entry.sketchDataUrl.length > 0) {
            const binary = dataUrlToBinary(entry.sketchDataUrl);
            if (binary) {
              await assetsTable.put({
                id: assetId(entry.id, 'sketch'),
                entryId: entry.id,
                date: entry.date,
                kind: 'sketch',
                mime: binary.mime,
                bytes: binary.bytes,
                updatedAt: entry.updatedAt ?? now,
              });
              next.hasSketch = true;
              delete next.sketchDataUrl;
              changed = true;
            }
          }

          if (
            typeof entry.annotationDataUrl === 'string' &&
            entry.annotationDataUrl.length > 0
          ) {
            const binary = dataUrlToBinary(entry.annotationDataUrl);
            if (binary) {
              await assetsTable.put({
                id: assetId(entry.id, 'annotation'),
                entryId: entry.id,
                date: entry.date,
                kind: 'annotation',
                mime: binary.mime,
                bytes: binary.bytes,
                updatedAt: entry.updatedAt ?? now,
              });
              next.hasAnnotation = true;
              delete next.annotationDataUrl;
              changed = true;
            }
          }

          if (changed) {
            await entriesTable.put(next);
          }
        }
      });
  }
}

export const db = new MirrDatabase();
