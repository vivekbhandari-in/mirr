import { CalendarPlus, Check, ChevronLeft, Download, FileJson, FileText, Lock, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import type { JournalEntry, Settings, ThemePreference } from '../../services/db';
import {
  downloadTextFile,
  formatEntriesAsJson,
  formatEntriesAsMarkdown,
  formatReminderIcs,
} from '../../services/export';
import { hashPasscode, isValidPin } from '../../services/lock';
import { validatePreferredName } from '../../services/settings';
import { getTodayKey } from '../../services/date';
import { PrivacyLockScreen } from '../lock/PrivacyLockScreen';
import type { UpdateCheckResult } from '../pwa/useAppUpdater';

interface SettingsViewProps {
  settings: Settings;
  entries: readonly JournalEntry[];
  checkingUpdates?: boolean;
  onCheckUpdates?: () => Promise<UpdateCheckResult>;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<Omit<Settings, 'id'>>) => Promise<void>;
  onResetAllData: () => Promise<void>;
  onToast: (message: string) => void;
}

export function SettingsView({
  settings,
  entries,
  checkingUpdates = false,
  onCheckUpdates,
  onBack,
  onUpdateSettings,
  onResetAllData,
  onToast,
}: SettingsViewProps) {
  const [nameInput, setNameInput] = useState(settings.preferredName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSaveState, setNameSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [pinSetupOpen, setPinSetupOpen] = useState(false);
  const saveFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setNameInput(settings.preferredName);
  }, [settings.preferredName]);

  useEffect(() => {
    return () => {
      if (saveFeedbackTimerRef.current !== null) {
        window.clearTimeout(saveFeedbackTimerRef.current);
      }
    };
  }, []);

  const handleNameChange = (value: string) => {
    setNameInput(value);
    const error = validatePreferredName(value);
    setNameError(error);
    if (error) {
      setNameSaveState('idle');
      return;
    }
    setNameSaveState('saving');
    if (saveFeedbackTimerRef.current !== null) {
      window.clearTimeout(saveFeedbackTimerRef.current);
    }
    void onUpdateSettings({ preferredName: value.trim() }).then(() => {
      setNameSaveState('saved');
      saveFeedbackTimerRef.current = window.setTimeout(() => {
        setNameSaveState('idle');
      }, 1600);
    });
  };

  const handleThemeChange = (theme: ThemePreference) => {
    void onUpdateSettings({ theme });
  };

  const handleExportMarkdown = () => {
    if (entries.length === 0) {
      onToast('No entries to export yet.');
      return;
    }
    const content = formatEntriesAsMarkdown(entries);
    downloadTextFile(
      `mirr-journal-${getTodayKey()}.md`,
      content,
      'text/markdown;charset=utf-8',
    );
    onToast('Markdown exported.');
  };

  const handleExportJson = () => {
    if (entries.length === 0) {
      onToast('No entries to export yet.');
      return;
    }
    const content = formatEntriesAsJson(entries, settings);
    downloadTextFile(
      `mirr-journal-${getTodayKey()}.json`,
      content,
      'application/json;charset=utf-8',
    );
    onToast('JSON exported.');
  };

  const handleDownloadReminderIcs = () => {
    const ics = formatReminderIcs(settings.reminderTime);
    downloadTextFile(
      'mirr-daily-reminder.ics',
      ics,
      'text/calendar;charset=utf-8',
    );
    onToast('Calendar reminder downloaded.');
  };

  const handleSavePin = async (pin: string): Promise<boolean> => {
    if (!isValidPin(pin)) return false;
    const hash = await hashPasscode(pin);
    await onUpdateSettings({ passcodeHash: hash });
    setPinSetupOpen(false);
    onToast('Passcode lock enabled.');
    return true;
  };

  const handleRemovePin = () => {
    void onUpdateSettings({ passcodeHash: null }).then(() => {
      onToast('Passcode lock removed.');
    });
  };

  const handleCheckUpdates = async () => {
    if (!onCheckUpdates) return;
    const result = await onCheckUpdates();
    if (result === 'updated') {
      onToast('Update found — tap Refresh to apply.');
    } else if (result === 'latest') {
      onToast("You're on the latest version.");
    } else {
      onToast('Updates check automatically when online.');
    }
  };

  const handleConfirmWipe = async () => {
    setConfirmWipeOpen(false);
    await onResetAllData();
    setNameInput('');
    setNameError(null);
    onToast('Journal deleted.');
  };

  return (
    <main
      aria-label="Settings"
      className="mx-auto flex w-full max-w-[600px] flex-1 flex-col gap-5 overflow-y-auto px-5 pt-4 pb-[112px] sm:px-6 md:pt-8 md:pb-[124px]"
    >
      <header
        style={{ ['--stagger-delay' as string]: '0ms' }}
        className="stagger-item grid grid-cols-[48px_1fr_48px] items-center text-center"
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="ghost-btn flex items-center justify-center rounded-full border-0 bg-transparent"
        >
          <ChevronLeft size={22} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <h1
          className="font-semibold tracking-[-0.02em]"
          style={{ fontSize: 'var(--text-lg)', lineHeight: 1.3 }}
        >
          Settings
        </h1>
        <span aria-hidden="true" />
      </header>

      <section
        aria-label="Profile and appearance"
        style={{ ['--stagger-delay' as string]: '40ms' }}
        className="paper-card stagger-item flex flex-col gap-2 rounded-[24px] p-5"
      >
        <div className="flex flex-col gap-1">
          <div className="flex min-h-[52px] items-center justify-between gap-4">
            <label htmlFor="settings-name" style={{ fontSize: 'var(--text-base)' }}>
              Your name
            </label>
            <input
              id="settings-name"
              type="text"
              value={nameInput}
              onChange={(event) => handleNameChange(event.target.value)}
              placeholder="you"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'settings-name-error' : undefined}
              className="min-h-[48px] w-[56%] rounded-[14px] border px-3.5 outline-none"
              style={{
                borderColor: nameError ? 'var(--ink)' : 'var(--line)',
                backgroundColor: 'var(--bg)',
                fontSize: 'var(--text-base)',
              }}
            />
          </div>
          {nameError ? (
            <p
              id="settings-name-error"
              role="alert"
              className="text-right"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
            >
              {nameError}
            </p>
          ) : (
            nameSaveState !== 'idle' && (
              <p
                role="status"
                aria-live="polite"
                className="flex items-center justify-end gap-1"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
              >
                {nameSaveState === 'saved' && (
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                )}
                <span>{nameSaveState === 'saving' ? 'Saving…' : 'Saved'}</span>
              </p>
            )
          )}
        </div>

        <div
          className="my-1 border-t"
          style={{ borderColor: 'var(--line)' }}
        />

        <div className="flex min-h-[52px] items-center justify-between gap-4">
          <label htmlFor="settings-theme" style={{ fontSize: 'var(--text-base)' }}>
            Theme
          </label>
          <select
            id="settings-theme"
            value={settings.theme}
            onChange={(event) =>
              handleThemeChange(event.target.value as ThemePreference)
            }
            className="min-h-[48px] rounded-[14px] border px-3.5 outline-none"
            style={{
              borderColor: 'var(--line)',
              backgroundColor: 'var(--bg)',
              color: 'var(--ink)',
              fontSize: 'var(--text-base)',
            }}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </div>

        <div
          className="my-1 border-t"
          style={{ borderColor: 'var(--line)' }}
        />

        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4">
          <span style={{ fontSize: 'var(--text-base)' }}>Paper texture</span>
          <input
            type="checkbox"
            checked={settings.paperGrainEnabled}
            onChange={(event) =>
              void onUpdateSettings({ paperGrainEnabled: event.target.checked })
            }
            className="h-5 w-5 accent-[var(--ink)]"
          />
        </label>
      </section>

      <section
        aria-label="Reminders"
        style={{ ['--stagger-delay' as string]: '80ms' }}
        className="paper-card stagger-item flex flex-col gap-2 rounded-[24px] p-5"
      >
        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4">
          <span style={{ fontSize: 'var(--text-base)' }}>Gentle daily nudge</span>
          <input
            type="checkbox"
            checked={settings.reminderEnabled}
            onChange={(event) =>
              void onUpdateSettings({ reminderEnabled: event.target.checked })
            }
            className="h-5 w-5 accent-[var(--ink)]"
          />
        </label>

        {settings.reminderEnabled && (
          <div className="flex min-h-[48px] items-center justify-between gap-4">
            <label htmlFor="settings-reminder-time" style={{ fontSize: 'var(--text-base)', color: 'var(--muted)' }}>
              Time
            </label>
            <input
              id="settings-reminder-time"
              type="time"
              value={settings.reminderTime}
              onChange={(event) =>
                void onUpdateSettings({ reminderTime: event.target.value })
              }
              className="min-h-[48px] rounded-[14px] border px-3.5 outline-none"
              style={{
                borderColor: 'var(--line)',
                backgroundColor: 'var(--bg)',
                fontSize: 'var(--text-base)',
              }}
            />
          </div>
        )}

        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', lineHeight: 1.5 }}>
          Because MIRR runs privately with no server, web browsers cannot reliably send reminders while the app is closed. The nudge appears gently inside MIRR when you open it after your chosen time.
        </p>

        <button
          type="button"
          onClick={handleDownloadReminderIcs}
          className="ghost-btn mt-1 flex min-h-[48px] w-full items-center justify-between rounded-[16px] border px-4"
          style={{
            borderColor: 'var(--line)',
            backgroundColor: 'transparent',
            fontSize: 'var(--text-sm)',
          }}
        >
          <span className="flex items-center gap-2.5">
            <CalendarPlus size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>Add daily reminder to calendar (.ics)</span>
          </span>
          <Download size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--muted)' }} />
        </button>
      </section>

      <section
        aria-label="Export"
        style={{ ['--stagger-delay' as string]: '120ms' }}
        className="paper-card stagger-item flex flex-col gap-3 rounded-[24px] p-5"
      >
        <p className="font-medium" style={{ fontSize: 'var(--text-base)' }}>
          Export your journal
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="ghost-btn flex min-h-[48px] items-center justify-center gap-2 rounded-full border px-4"
            style={{
              borderColor: 'var(--line)',
              backgroundColor: 'transparent',
              fontSize: 'var(--text-sm)',
            }}
          >
            <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Download Markdown</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="ghost-btn flex min-h-[48px] items-center justify-center gap-2 rounded-full border px-4"
            style={{
              borderColor: 'var(--line)',
              backgroundColor: 'transparent',
              fontSize: 'var(--text-sm)',
            }}
          >
            <FileJson size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Download JSON</span>
          </button>
        </div>
      </section>

      <section
        aria-label="Privacy and advanced settings"
        style={{ ['--stagger-delay' as string]: '160ms' }}
        className="paper-card stagger-item flex flex-col rounded-[24px] px-5 py-2"
      >
        <details className="group">
          <summary
            className="flex min-h-[52px] cursor-pointer list-none items-center justify-between font-medium"
            style={{ fontSize: 'var(--text-base)' }}
          >
            <span>Privacy</span>
            <span
              aria-hidden="true"
              className="accordion-icon"
              style={{ color: 'var(--muted)' }}
            >
              +
            </span>
          </summary>
          <div className="flex flex-col gap-3 pb-4">
            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4">
              <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}>
                Blur page when switching apps
              </span>
              <input
                type="checkbox"
                checked={settings.privacyVeilEnabled}
                onChange={(event) =>
                  void onUpdateSettings({ privacyVeilEnabled: event.target.checked })
                }
                className="h-5 w-5 accent-[var(--ink)]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="flex items-center gap-2"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
              >
                <Lock size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {settings.passcodeHash ? 'Passcode lock is on' : '4-digit passcode lock'}
                </span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPinSetupOpen(true)}
                  className="ghost-btn min-h-[48px] rounded-full border px-4"
                  style={{
                    borderColor: 'var(--line)',
                    backgroundColor: 'transparent',
                    color: 'var(--ink)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {settings.passcodeHash ? 'Change' : 'Set passcode'}
                </button>
                {settings.passcodeHash && (
                  <button
                    type="button"
                    onClick={handleRemovePin}
                    className="ghost-btn min-h-[48px] rounded-full border-0 bg-transparent px-3"
                    style={{
                      color: 'var(--muted)',
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', lineHeight: 1.6 }}>
              Your pages stay only inside this browser&apos;s local storage (IndexedDB). They are not sent to any server, and they are <strong>not encrypted</strong>. The passcode keeps casual glances out; clearing browser data removes everything, so download a Markdown or JSON backup whenever you want a copy.
            </p>
          </div>
        </details>

        <div className="border-t" style={{ borderColor: 'var(--line)' }} />

        <details className="group">
          <summary
            className="flex min-h-[52px] cursor-pointer list-none items-center justify-between font-medium"
            style={{ fontSize: 'var(--text-base)' }}
          >
            <span>Advanced</span>
            <span
              aria-hidden="true"
              className="accordion-icon"
              style={{ color: 'var(--muted)' }}
            >
              +
            </span>
          </summary>
          <div className="flex flex-col gap-2 pb-4">
            {onCheckUpdates && (
              <button
                type="button"
                disabled={checkingUpdates}
                onClick={() => void handleCheckUpdates()}
                className="ghost-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border px-5 font-medium"
                style={{
                  borderColor: 'var(--line)',
                  backgroundColor: 'transparent',
                  color: 'var(--ink)',
                  fontSize: 'var(--text-sm)',
                  opacity: checkingUpdates ? 0.6 : 1,
                }}
              >
                <RefreshCw
                  size={15}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className={checkingUpdates ? 'animate-spin' : ''}
                />
                <span>{checkingUpdates ? 'Checking…' : 'Check for updates'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmWipeOpen(true)}
              className="ghost-btn flex min-h-[48px] w-full items-center justify-center rounded-full border px-5 font-medium"
              style={{
                borderColor: 'var(--line)',
                backgroundColor: 'transparent',
                color: 'var(--ink)',
                fontSize: 'var(--text-sm)',
              }}
            >
              Delete all journal data
            </button>
          </div>
        </details>
      </section>

      <ConfirmDialog
        open={confirmWipeOpen}
        message="Delete every page and your name? This can't be undone."
        confirmLabel="Delete all"
        cancelLabel="Cancel"
        onConfirm={() => void handleConfirmWipe()}
        onCancel={() => setConfirmWipeOpen(false)}
      />

      {pinSetupOpen && (
        <PrivacyLockScreen
          mode="setup"
          onSubmitPin={handleSavePin}
          onCancel={() => setPinSetupOpen(false)}
        />
      )}
    </main>
  );
}
