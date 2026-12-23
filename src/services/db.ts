import Dexie, { type Table } from 'dexie';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface JournalEntry {
  id: string;
  date: string; // YYYY-MM-DD (local calendar date)
  content: string;
  promptId?: string;
  tags?: string[]; // Optional lightweight category tags (e.g. Work, Health)
  sealedUntil?: string; // YYYY-MM-DD (optional Time Capsule seal date)
  sketchDataUrl?: string; // Optional transparent PNG freehand sketch
  sketchPosition?: 'top' | 'bottom'; // Position of doodle relative to written text
  annotationDataUrl?: string; // Optional transparent PNG ink/highlight drawn directly over text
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

  constructor(name = 'mirr-db') {
    super(name);
    this.version(1).stores({
      entries: 'id, &date, updatedAt',
      settings: 'id',
    });
  }
}

export const db = new MirrDatabase();
