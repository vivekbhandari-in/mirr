import {
  DEFAULT_SETTINGS,
  DEFAULT_SETTINGS_ID,
  db,
  type MirrDatabase,
  type Settings,
  type ThemePreference,
} from './db';

export const MAX_NAME_LENGTH = 20;

export function applyThemePreference(theme: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'system') {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
}

export function validatePreferredName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length > MAX_NAME_LENGTH) {
    return `Use ${MAX_NAME_LENGTH} characters or fewer.`;
  }
  return null;
}

export function createSettingsService(database: MirrDatabase = db) {
  async function getSettings(): Promise<Settings> {
    const existing = await database.settings.get(DEFAULT_SETTINGS_ID);
    if (existing) {
      return {
        ...DEFAULT_SETTINGS,
        ...existing,
        id: DEFAULT_SETTINGS_ID,
      };
    }
    return { ...DEFAULT_SETTINGS };
  }

  async function updateSettings(
    patch: Partial<Omit<Settings, 'id'>>,
  ): Promise<Settings> {
    const current = await getSettings();
    const next: Settings = {
      ...current,
      ...patch,
      id: DEFAULT_SETTINGS_ID,
    };
    await database.settings.put(next);
    return next;
  }

  async function resetAllData(): Promise<Settings> {
    const current = await getSettings();
    const next: Settings = {
      ...DEFAULT_SETTINGS,
      theme: current.theme,
      hasSeenWelcome: true,
      installPromptDismissed: current.installPromptDismissed,
      paperGrainEnabled: current.paperGrainEnabled,
    };
    await database.transaction('rw', database.entries, database.settings, async () => {
      await database.entries.clear();
      await database.settings.put(next);
    });
    return next;
  }

  return {
    getSettings,
    updateSettings,
    resetAllData,
  };
}

export const settingsService = createSettingsService(db);
