import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from '../components/BottomNav';
import { Toast } from '../components/Toast';
import { EditorSheet } from '../features/editor/EditorSheet';
import { HomeView } from '../features/home/HomeView';
import { InstallBanner } from '../features/install/InstallBanner';
import { useInstallPrompt } from '../features/install/useInstallPrompt';
import { JournalView } from '../features/journal/JournalView';
import { SettingsView } from '../features/settings/SettingsView';
import { WelcomeSheet } from '../features/welcome/WelcomeSheet';
import { getTodayKey } from '../services/date';
import { DEFAULT_SETTINGS, type JournalEntry, type Settings } from '../services/db';
import { entriesService } from '../services/entries';
import { applyThemePreference, settingsService } from '../services/settings';
import { AppLayout } from './layout';
import type { TabId } from './routes';

const TOAST_DURATION_MS = 2400;

function isPastReminderTime(reminderTime: string, now: Date = new Date()): boolean {
  const [hourStr = '20', minuteStr = '00'] = reminderTime.split(':');
  const targetMinutes = (Number(hourStr) || 0) * 60 + (Number(minuteStr) || 0);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return currentMinutes >= targetMinutes;
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  const [editorDate, setEditorDate] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshEntries = useCallback(async () => {
    const all = await entriesService.getAllEntries();
    setEntries(all);
  }, []);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const [loadedEntries, loadedSettings] = await Promise.all([
          entriesService.getAllEntries(),
          settingsService.getSettings(),
        ]);
        if (!active) return;
        setEntries(loadedEntries);
        setSettings(loadedSettings);
        applyThemePreference(loadedSettings.theme);
      } catch {
        if (!active) return;
        showToast('Storage unavailable. Copy your words elsewhere.');
      } finally {
        if (active) setLoaded(true);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [showToast]);

  const entryDates = useMemo(() => new Set(entries.map((e) => e.date)), [entries]);
  const todayKey = getTodayKey();
  const todayEntry = useMemo(
    () => entries.find((e) => e.date === todayKey),
    [entries, todayKey],
  );
  const activeEditorEntry = useMemo(
    () => (editorDate ? entries.find((e) => e.date === editorDate) : undefined),
    [entries, editorDate],
  );

  const showReminderNudge =
    loaded &&
    settings.hasSeenWelcome &&
    settings.reminderEnabled &&
    !todayEntry &&
    isPastReminderTime(settings.reminderTime);

  const openEditor = useCallback((dateKey: string) => {
    setEditorDate(dateKey);
  }, []);

  const handleEntrySaved = useCallback((saved: JournalEntry | null, dateKey: string) => {
    setEntries((prev) => {
      const without = prev.filter((e) => e.date !== dateKey);
      if (!saved) return without;
      return [saved, ...without].sort((a, b) => b.date.localeCompare(a.date));
    });
  }, []);

  const handleDeleteEntry = useCallback(
    async (dateKey: string) => {
      await entriesService.deleteEntry(dateKey);
      setEntries((prev) => prev.filter((e) => e.date !== dateKey));
      showToast('Page deleted.');
    },
    [showToast],
  );

  const handleEditorClose = useCallback(
    (result: { saved: boolean; hadContent: boolean; deleted?: boolean }) => {
      setEditorDate(null);
      void refreshEntries();
      if (!result.deleted && result.saved && result.hadContent) {
        showToast('Kept. This page is yours.');
      }
    },
    [refreshEntries, showToast],
  );

  const handleUpdateSettings = useCallback(
    async (patch: Partial<Omit<Settings, 'id'>>) => {
      try {
        const updated = await settingsService.updateSettings(patch);
        setSettings(updated);
        if (patch.theme !== undefined) {
          applyThemePreference(updated.theme);
        }
      } catch {
        showToast("Couldn't save your settings.");
      }
    },
    [showToast],
  );

  const handleResetAllData = useCallback(async () => {
    const reset = await settingsService.resetAllData();
    setEntries([]);
    setSettings(reset);
    setEditorDate(null);
    setActiveTab('home');
  }, []);

  const handleWelcomeComplete = useCallback(
    (data: { preferredName: string; reminderEnabled: boolean; reminderTime: string }) => {
      void handleUpdateSettings({
        preferredName: data.preferredName,
        reminderEnabled: data.reminderEnabled,
        reminderTime: data.reminderTime,
        hasSeenWelcome: true,
      });
    },
    [handleUpdateSettings],
  );

  const handleWelcomeSkip = useCallback(() => {
    void handleUpdateSettings({ hasSeenWelcome: true });
  }, [handleUpdateSettings]);

  const editorOpen = editorDate !== null;
  const welcomeOpen = loaded && !settings.hasSeenWelcome;
  const installPrompt = useInstallPrompt(settings.installPromptDismissed);

  const handleDontShowInstallAgain = useCallback(() => {
    void handleUpdateSettings({ installPromptDismissed: true });
    showToast("Won't show that again.");
  }, [handleUpdateSettings, showToast]);

  if (!loaded) {
    return (
      <AppLayout>
        <main
          aria-label="Loading MIRR"
          aria-busy="true"
          className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
        >
          <span
            className="font-semibold tracking-[-0.02em]"
            style={{ fontSize: 'var(--text-lg)', color: 'var(--ink)' }}
          >
            MIRR
          </span>
          <span
            aria-hidden="true"
            data-pulsing="true"
            className="status-dot h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'var(--muted)' }}
          />
          <span className="sr-only">Loading your journal</span>
        </main>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      {activeTab === 'home' && (
        <HomeView
          preferredName={settings.preferredName}
          todayPreview={todayEntry?.content}
          entryDates={entryDates}
          away={editorOpen}
          showReminderNudge={showReminderNudge}
          installPrompt={
            !welcomeOpen && !editorOpen && installPrompt.shouldShow ? (
              <InstallBanner
                isIos={installPrompt.isIos}
                hasNativePrompt={installPrompt.hasNativePrompt}
                onInstall={installPrompt.triggerInstall}
                onLater={installPrompt.snooze}
                onDontShowAgain={handleDontShowInstallAgain}
              />
            ) : null
          }
          onOpenCalendar={() => setActiveTab('journal')}
          onOpenSettings={() => setActiveTab('settings')}
          onSelectDate={openEditor}
          onStartWriting={() => openEditor(todayKey)}
        />
      )}

      {activeTab === 'journal' && (
        <JournalView
          entries={entries}
          entryDates={entryDates}
          onBack={() => setActiveTab('home')}
          onSelectDate={openEditor}
          onWriteToday={() => openEditor(todayKey)}
          onDeleteEntry={handleDeleteEntry}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          settings={settings}
          entries={entries}
          onBack={() => setActiveTab('home')}
          onUpdateSettings={handleUpdateSettings}
          onResetAllData={handleResetAllData}
          onToast={showToast}
        />
      )}

      <BottomNav
        activeTab={activeTab}
        onSelect={setActiveTab}
        hidden={editorOpen || welcomeOpen}
      />

      <EditorSheet
        open={editorOpen}
        date={editorDate}
        initialEntry={activeEditorEntry}
        saveEntry={(input) => entriesService.saveEntry(input)}
        onEntrySaved={handleEntrySaved}
        onDeleteEntry={handleDeleteEntry}
        onClose={handleEditorClose}
      />

      <WelcomeSheet
        open={welcomeOpen}
        onComplete={handleWelcomeComplete}
        onSkip={handleWelcomeSkip}
      />

      <Toast message={toastMessage} />
    </AppLayout>
  );
}
