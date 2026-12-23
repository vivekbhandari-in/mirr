import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MirrDatabase } from './db';
import { createEntriesService } from './entries';
import {
  applyThemePreference,
  createSettingsService,
  validatePreferredName,
} from './settings';

describe('settings service', () => {
  let db: MirrDatabase;
  let settingsService: ReturnType<typeof createSettingsService>;
  let entriesService: ReturnType<typeof createEntriesService>;

  beforeEach(() => {
    db = new MirrDatabase(`mirr-settings-${Math.random().toString(36).slice(2)}`);
    settingsService = createSettingsService(db);
    entriesService = createEntriesService(db);
    delete document.documentElement.dataset.theme;
  });

  afterEach(async () => {
    await db.delete();
  });

  it('returns defaults before any settings are stored', async () => {
    const settings = await settingsService.getSettings();
    expect(settings.preferredName).toBe('');
    expect(settings.theme).toBe('system');
    expect(settings.hasSeenWelcome).toBe(false);
  });

  it('validates preferred name length', () => {
    expect(validatePreferredName('Adnan')).toBeNull();
    expect(validatePreferredName('a'.repeat(20))).toBeNull();
    expect(validatePreferredName('a'.repeat(21))).toBe(
      'Use 20 characters or fewer.',
    );
  });

  it('persists updates and applies theme preference to documentElement', async () => {
    const updated = await settingsService.updateSettings({
      preferredName: 'Vivek',
      theme: 'dark',
      reminderEnabled: true,
      reminderTime: '21:15',
      hasSeenWelcome: true,
    });

    expect(updated.preferredName).toBe('Vivek');
    expect((await settingsService.getSettings()).reminderTime).toBe('21:15');

    applyThemePreference('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    applyThemePreference('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    applyThemePreference('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('resets entries and name while keeping theme and welcome flag', async () => {
    await entriesService.saveEntry({ date: '2026-12-24', content: 'Keep me?' });
    await settingsService.updateSettings({
      preferredName: 'Vivek',
      theme: 'dark',
      hasSeenWelcome: true,
    });

    const reset = await settingsService.resetAllData();
    expect(await entriesService.getAllEntries()).toHaveLength(0);
    expect(reset.preferredName).toBe('');
    expect(reset.theme).toBe('dark');
    expect(reset.hasSeenWelcome).toBe(true);
  });
});
