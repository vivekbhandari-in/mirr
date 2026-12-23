import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FloatingActionPill } from '../components/FloatingActionPill';
import { Toast } from '../components/Toast';
import { EditorSheet, type EditorMode } from '../features/editor/EditorSheet';
import { toggleCheckboxLine } from '../features/editor/markdownFormat';
import { HomeView } from '../features/home/HomeView';
import { InstallBanner } from '../features/install/InstallBanner';
import { useInstallPrompt } from '../features/install/useInstallPrompt';
import { JournalView } from '../features/journal/JournalView';
import { PrivacyLockScreen } from '../features/lock/PrivacyLockScreen';
import { useAppUpdater } from '../features/pwa/useAppUpdater';
import { SettingsView } from '../features/settings/SettingsView';
import { WelcomeSheet } from '../features/welcome/WelcomeSheet';
import { getTodayKey } from '../services/date';
import { DEFAULT_SETTINGS, type JournalEntry, type Settings } from '../services/db';
import { findEchoEntry } from '../services/echo';
import { entriesService, isEntrySealed } from '../services/entries';
import { verifyPasscode } from '../services/lock';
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
  const [editorInitialMode, setEditorInitialMode] = useState<EditorMode>('write');
  const [isLocked, setIsLocked] = useState(false);
  const [isVeiled, setIsVeiled] = useState(false);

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
        if (loadedSettings.passcodeHash) {
          setIsLocked(true);
        }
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

  useEffect(() => {
    if (!loaded) return;
    const handleVisibility = () => {
      const hidden = document.visibilityState === 'hidden';
      if (settings.privacyVeilEnabled) {
        setIsVeiled(hidden);
      }
      if (hidden && settings.passcodeHash) {
        setIsLocked(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [loaded, settings.privacyVeilEnabled, settings.passcodeHash]);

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
  const echo = useMemo(() => findEchoEntry(entries, todayKey), [entries, todayKey]);

  const browsableDates = useMemo(() => {
    return entries
      .filter((entry) => !isEntrySealed(entry, todayKey))
      .map((entry) => entry.date)
      .sort((a, b) => a.localeCompare(b));
  }, [entries, todayKey]);

  const { prevDate, nextDate } = useMemo(() => {
    if (!editorDate) return { prevDate: null, nextDate: null };
    const prev = [...browsableDates].reverse().find((d) => d < editorDate) ?? null;
    const next = browsableDates.find((d) => d > editorDate) ?? null;
    return { prevDate: prev, nextDate: next };
  }, [browsableDates, editorDate]);

  const showReminderNudge =
    loaded &&
    settings.hasSeenWelcome &&
    settings.reminderEnabled &&
    !todayEntry &&
    isPastReminderTime(settings.reminderTime);

  const openEditor = useCallback((dateKey: string, mode: EditorMode = 'write') => {
    setEditorInitialMode(mode);
    setEditorDate(dateKey);
  }, []);

  const editorOpen = editorDate !== null;
  const welcomeOpen = loaded && !settings.hasSeenWelcome;
  const installPrompt = useInstallPrompt(settings.installPromptDismissed);
  const appUpdater = useAppUpdater(editorOpen);

  useEffect(() => {
    if (!loaded || activeTab !== 'home' || editorOpen || welcomeOpen || isLocked) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (event.key.toLowerCase() === 'w') {
        event.preventDefault();
        openEditor(todayKey, 'write');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [loaded, activeTab, editorOpen, welcomeOpen, isLocked, openEditor, todayKey]);

  const handleEntrySaved = useCallback((saved: JournalEntry | null, dateKey: string) => {
    setEntries((prev) => {
      const without = prev.filter((e) => e.date !== dateKey);
      if (!saved) return without;
      return [saved, ...without].sort((a, b) => b.date.localeCompare(a.date));
    });
  }, []);

  const handleHomeToggleCheckbox = useCallback(
    (lineIndex: number) => {
      if (!todayEntry) return;
      const nextContent = toggleCheckboxLine(todayEntry.content, lineIndex);
      void entriesService
        .saveEntry({
          date: todayEntry.date,
          content: nextContent,
          promptId: todayEntry.promptId,
          tags: todayEntry.tags,
          sealedUntil: todayEntry.sealedUntil,
          sketchDataUrl: todayEntry.sketchDataUrl,
        })
        .then((saved) => handleEntrySaved(saved, todayEntry.date));
    },
    [todayEntry, handleEntrySaved],
  );

  const handleHomeTagsChange = useCallback(
    (nextTags: string[]) => {
      if (!todayEntry) {
        // Save a subtle tag draft only when user adds text/sketch, OR persist immediately
        // if entry exists. Keep empty-entry invariant by storing on existing entry only.
        if (nextTags.length > 0) {
          showToast('Start writing to save tags on today\'s page.');
        }
        return;
      }
      void entriesService
        .saveEntry({
          date: todayEntry.date,
          content: todayEntry.content,
          promptId: todayEntry.promptId,
          tags: nextTags,
          sealedUntil: todayEntry.sealedUntil,
          sketchDataUrl: todayEntry.sketchDataUrl,
        })
        .then((saved) => handleEntrySaved(saved, todayEntry.date));
    },
    [todayEntry, handleEntrySaved, showToast],
  );

  const handleUnsealEntry = useCallback(
    async (dateKey: string) => {
      const unsealed = await entriesService.unsealEntry(dateKey);
      handleEntrySaved(unsealed, dateKey);
      showToast('Page unsealed.');
    },
    [handleEntrySaved, showToast],
  );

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
    setIsLocked(false);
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

  const handleDontShowInstallAgain = useCallback(() => {
    void handleUpdateSettings({ installPromptDismissed: true });
    showToast("Won't show that again.");
  }, [handleUpdateSettings, showToast]);

  const handleUnlockPin = useCallback(
    async (pin: string) => {
      if (!settings.passcodeHash) {
        setIsLocked(false);
        return true;
      }
      const ok = await verifyPasscode(pin, settings.passcodeHash);
      if (ok) {
        setIsLocked(false);
      }
      return ok;
    },
    [settings.passcodeHash],
  );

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
            style={{ backgroundColor: 'var(--sage)' }}
          />
          <span className="sr-only">Loading your journal</span>
        </main>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      {settings.paperGrainEnabled && <div aria-hidden="true" className="paper-grain" />}

      {activeTab === 'home' && (
        <HomeView
          preferredName={settings.preferredName}
          todayContent={
            todayEntry && !isEntrySealed(todayEntry, todayKey)
              ? todayEntry.content
              : ''
          }
          todayTags={
            todayEntry && !isEntrySealed(todayEntry, todayKey)
              ? todayEntry.tags ?? []
              : []
          }
          todaySketchDataUrl={
            todayEntry && !isEntrySealed(todayEntry, todayKey)
              ? todayEntry.sketchDataUrl
              : undefined
          }
          echo={echo}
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
          onSelectDate={(dateKey) => openEditor(dateKey, 'write')}
          onStartWriting={() => openEditor(todayKey, 'write')}
          onStartDrawing={() => openEditor(todayKey, 'draw')}
          onToggleCheckbox={handleHomeToggleCheckbox}
          onTagsChange={handleHomeTagsChange}
        />
      )}

      {activeTab === 'journal' && (
        <JournalView
          entries={entries}
          entryDates={entryDates}
          onBack={() => setActiveTab('home')}
          onOpenSettings={() => setActiveTab('settings')}
          onSelectDate={(dateKey) => openEditor(dateKey, 'write')}
          onUnsealEntry={handleUnsealEntry}
          onWriteToday={() => openEditor(todayKey, 'write')}
          onDeleteEntry={handleDeleteEntry}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          settings={settings}
          entries={entries}
          checkingUpdates={appUpdater.checking}
          onCheckUpdates={appUpdater.checkForUpdates}
          onBack={() => setActiveTab('home')}
          onOpenJournal={() => setActiveTab('journal')}
          onUpdateSettings={handleUpdateSettings}
          onResetAllData={handleResetAllData}
          onToast={showToast}
        />
      )}

      <FloatingActionPill
        onWrite={() => openEditor(todayKey, 'write')}
        onDraw={() => openEditor(todayKey, 'draw')}
        hidden={editorOpen || welcomeOpen || isLocked}
      />

      <EditorSheet
        open={editorOpen}
        date={editorDate}
        initialEntry={activeEditorEntry}
        initialMode={editorInitialMode}
        prevDate={prevDate}
        nextDate={nextDate}
        saveEntry={(input) => entriesService.saveEntry(input)}
        onEntrySaved={handleEntrySaved}
        onDeleteEntry={handleDeleteEntry}
        onNavigateDate={(dateKey) => openEditor(dateKey, editorInitialMode)}
        onClose={handleEditorClose}
      />

      <WelcomeSheet
        open={welcomeOpen}
        onComplete={handleWelcomeComplete}
        onSkip={handleWelcomeSkip}
      />

      {isLocked && settings.passcodeHash && (
        <PrivacyLockScreen mode="unlock" onSubmitPin={handleUnlockPin} />
      )}

      {isVeiled && !isLocked && (
        <div
          aria-hidden="true"
          className="privacy-veil pointer-events-none fixed inset-0 z-[80]"
        />
      )}

      {appUpdater.updateReady && (
        <div
          role="status"
          aria-live="polite"
          className="toast-pill fixed top-4 left-1/2 z-[75] flex -translate-x-1/2 items-center gap-3 rounded-full border py-1.5 pr-1.5 pl-4"
          style={{
            top: 'calc(14px + env(safe-area-inset-top, 0px))',
            backgroundColor: 'var(--ink)',
            color: 'var(--card)',
            borderColor: 'var(--ink)',
            boxShadow: 'var(--shadow-nav)',
            fontSize: 'var(--text-sm)',
          }}
        >
          <span className="whitespace-nowrap">Update ready</span>
          <button
            type="button"
            onClick={() => void appUpdater.applyUpdate()}
            className="min-h-[36px] min-w-0 rounded-full border-0 px-3.5 font-medium whitespace-nowrap"
            style={{
              backgroundColor: 'var(--card)',
              color: 'var(--ink)',
              fontSize: 'var(--text-sm)',
            }}
          >
            Refresh
          </button>
        </div>
      )}

      <Toast message={toastMessage} />
    </AppLayout>
  );
}
