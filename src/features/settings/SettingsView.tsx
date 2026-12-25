import { CalendarPlus, Check, Download, FileJson, FileText, Lock, RefreshCw, Share, Smartphone, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TopBar } from '../../components/TopBar';
import type { JournalEntry, Settings, ThemePreference } from '../../services/db';
import {
  downloadTextFile,
  formatEntriesAsJson,
  formatEntriesAsMarkdown,
  formatReminderIcs,
  parseJsonBackup,
  type ParsedBackupResult,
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
  isInstalled?: boolean;
  isIos?: boolean;
  isMobile?: boolean;
  hasNativeInstallPrompt?: boolean;
  onInstallApp?: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onCheckUpdates?: () => Promise<UpdateCheckResult>;
  onForceUpdate?: () => Promise<void>;
  onGetExportEntries?: () => Promise<JournalEntry[]>;
  onBack: () => void;
  onOpenJournal: () => void;
  onUpdateSettings: (patch: Partial<Omit<Settings, 'id'>>) => Promise<void>;
  onImportBackup?: (
    backup: ParsedBackupResult,
    mode: 'merge' | 'replace',
  ) => Promise<{ imported: number; skipped: number }>;
  onResetAllData: () => Promise<void>;
  onToast: (message: string) => void;
}

export function SettingsView({
  settings,
  entries,
  checkingUpdates = false,
  isInstalled = false,
  isIos = false,
  isMobile = false,
  hasNativeInstallPrompt = false,
  onInstallApp,
  onCheckUpdates,
  onForceUpdate,
  onGetExportEntries,
  onBack,
  onOpenJournal,
  onUpdateSettings,
  onImportBackup,
  onResetAllData,
  onToast,
}: SettingsViewProps) {
  const [nameInput, setNameInput] = useState(settings.preferredName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSaveState, setNameSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [pinSetupOpen, setPinSetupOpen] = useState(false);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [excludeSealedExport, setExcludeSealedExport] = useState(true);
  const [pendingBackup, setPendingBackup] = useState<ParsedBackupResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
    const content = formatEntriesAsMarkdown(entries, {
      excludeSealed: excludeSealedExport,
    });
    downloadTextFile(
      `mirr-journal-${getTodayKey()}.md`,
      content,
      'text/markdown;charset=utf-8',
    );
    onToast('Markdown exported.');
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = parseJsonBackup(text);
      if (parsed.entries.length === 0) {
        setImportError('No journal entries found in this backup file.');
        return;
      }
      setPendingBackup(parsed);
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : 'Could not read this backup file.',
      );
    }
  };

  const handleApplyImport = async (mode: 'merge' | 'replace') => {
    if (!pendingBackup || !onImportBackup) return;
    const target = pendingBackup;
    setPendingBackup(null);
    setImportError(null);
    const result = await onImportBackup(target, mode);
    if (result.imported === 0) {
      onToast('Everything in that backup is already up to date.');
    } else {
      onToast(
        `Restored ${result.imported} ${result.imported === 1 ? 'page' : 'pages'}.`,
      );
    }
  };

  const handleExportJson = async () => {
    if (entries.length === 0) {
      onToast('No entries to export yet.');
      return;
    }
    const exportSource = onGetExportEntries ? await onGetExportEntries() : entries;
    const content = formatEntriesAsJson(exportSource, settings);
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
      className="no-scrollbar mx-auto flex w-full max-w-[660px] flex-1 flex-col gap-5 overflow-y-auto px-5 pt-4 pb-[116px] sm:px-7 md:pt-5 md:pb-[124px]"
    >
      <div style={{ ['--stagger-delay' as string]: '0ms' }} className="stagger-item">
        <TopBar
          leftMode="back"
          rightMode="calendar"
          onLeft={onBack}
          onRight={onOpenJournal}
          centerContent={
            <h1
              className="font-semibold tracking-[-0.02em]"
              style={{ fontSize: 'var(--text-lg)', color: 'var(--ink)', lineHeight: 1.25 }}
            >
              Settings
            </h1>
          }
        />
      </div>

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
              className="field-control min-h-[48px] w-[56%] rounded-[14px] px-3.5"
              style={{
                borderColor: nameError ? 'var(--ink)' : undefined,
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
            className="field-control min-h-[48px] rounded-[14px] px-3.5"
            style={{ fontSize: 'var(--text-base)' }}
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
              className="field-control min-h-[48px] rounded-[14px] px-3.5"
              style={{ fontSize: 'var(--text-base)' }}
            />
          </div>
        )}

        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', lineHeight: 1.5 }}>
          Because MIRR runs privately with no server, web browsers cannot reliably send reminders while the app is closed. The nudge appears gently inside MIRR when you open it after your chosen time.
        </p>

        <button
          type="button"
          onClick={handleDownloadReminderIcs}
          className="glass-btn ghost-btn mt-1 flex min-h-[48px] w-full items-center justify-between rounded-[16px] px-4"
          style={{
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
            className="glass-btn ghost-btn flex min-h-[48px] items-center justify-center gap-2 rounded-full px-4"
            style={{ fontSize: 'var(--text-sm)' }}
          >
            <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Download Markdown</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="glass-btn ghost-btn flex min-h-[48px] items-center justify-center gap-2 rounded-full px-4"
            style={{ fontSize: 'var(--text-sm)' }}
          >
            <FileJson size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Download JSON</span>
          </button>
        </div>

        <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-4 px-1">
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
            Exclude sealed capsules from Markdown
          </span>
          <input
            type="checkbox"
            checked={excludeSealedExport}
            onChange={(event) => setExcludeSealedExport(event.target.checked)}
            className="h-4 w-4 accent-[var(--ink)]"
          />
        </label>

        {onImportBackup && (
          <>
            <div className="border-t" style={{ borderColor: 'var(--line)' }} />
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(event) => void handleFileChange(event)}
              className="hidden"
              aria-label="Choose JSON backup file"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="glass-btn ghost-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-4"
              style={{ fontSize: 'var(--text-sm)' }}
            >
              <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Restore JSON backup</span>
            </button>
            {importError && (
              <p role="alert" style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}>
                {importError}
              </p>
            )}
            {pendingBackup && (
              <div
                className="doodle-drawer-enter flex flex-col gap-2.5 rounded-[16px] border px-4 py-3"
                style={{
                  borderColor: 'var(--glass-border)',
                  backgroundColor: 'var(--card-subtle)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                <p style={{ color: 'var(--ink)' }}>
                  Found <strong>{pendingBackup.entries.length}</strong>{' '}
                  {pendingBackup.entries.length === 1 ? 'page' : 'pages'} in this backup.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleApplyImport('merge')}
                    className="primary-pill-btn min-h-[42px] flex-1 rounded-full px-4 font-medium"
                    style={{ fontSize: 'var(--text-sm)' }}
                  >
                    Merge
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleApplyImport('replace')}
                    className="glass-btn ghost-btn min-h-[42px] flex-1 rounded-full px-4"
                    style={{ fontSize: 'var(--text-sm)' }}
                  >
                    Replace all
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingBackup(null)}
                    className="ghost-btn min-h-[42px] rounded-full border-0 bg-transparent px-3"
                    style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Permanent website-only download/install card — automatically hidden inside installed app */}
      {!isInstalled && (
        <section
          aria-label="Install app"
          style={{ ['--stagger-delay' as string]: '140ms' }}
          className="paper-card stagger-item flex flex-col gap-3 rounded-[24px] p-5"
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-10 w-10 flex-none items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--sage-soft)', color: 'var(--sage)' }}
            >
              <Smartphone size={18} strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <p className="font-medium" style={{ fontSize: 'var(--text-base)', color: 'var(--ink)' }}>
                Install MIRR app
              </p>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
                Use it full-screen and offline on your {isMobile ? 'phone' : 'device'}.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (hasNativeInstallPrompt && onInstallApp) {
                void onInstallApp();
              } else {
                setInstallHelpOpen((prev) => !prev);
              }
            }}
            className="primary-pill-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 font-medium"
            style={{ fontSize: 'var(--text-sm)' }}
          >
            <Download size={16} strokeWidth={1.8} aria-hidden="true" />
            <span>
              {installHelpOpen && !hasNativeInstallPrompt
                ? 'Hide install steps'
                : 'Download app'}
            </span>
          </button>

          {installHelpOpen && !hasNativeInstallPrompt && (
            <div
              className="doodle-drawer-enter rounded-[16px] border px-4 py-3"
              style={{
                borderColor: 'var(--glass-border)',
                backgroundColor: 'var(--card-subtle)',
                fontSize: 'var(--text-sm)',
                color: 'var(--ink)',
                lineHeight: 1.55,
              }}
            >
              {isIos ? (
                <p className="flex flex-wrap items-center gap-1.5">
                  <span>Tap</span>
                  <Share size={14} strokeWidth={1.8} aria-label="Share" />
                  <span>
                    <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.
                  </span>
                </p>
              ) : isMobile ? (
                <p>
                  Open your browser menu (<strong>⋮</strong>) and choose{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
              ) : (
                <p>
                  Click the <strong>Install</strong> icon in your browser address bar
                  (or in Safari choose <strong>File → Add to Dock</strong>).
                </p>
              )}
            </div>
          )}
        </section>
      )}

      <section
        aria-label="App updates"
        style={{ ['--stagger-delay' as string]: '150ms' }}
        className="paper-card stagger-item flex flex-col gap-3 rounded-[24px] p-5"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-10 w-10 flex-none items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--pen-blue-soft)', color: 'var(--pen-blue)' }}
          >
            <RefreshCw
              size={17}
              strokeWidth={1.85}
              className={checkingUpdates ? 'animate-spin' : ''}
            />
          </span>
          <div className="min-w-0">
            <p className="font-medium" style={{ fontSize: 'var(--text-base)', color: 'var(--ink)' }}>
              App &amp; icon updates
            </p>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', lineHeight: 1.5 }}>
              Refresh cached app files without losing any journal entries.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={checkingUpdates}
          onClick={() => {
            if (onForceUpdate) {
              void onForceUpdate();
            } else {
              void handleCheckUpdates();
            }
          }}
          className="glass-btn ghost-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 font-medium"
          style={{
            fontSize: 'var(--text-sm)',
            opacity: checkingUpdates ? 0.6 : 1,
          }}
        >
          <RefreshCw
            size={15}
            strokeWidth={1.85}
            aria-hidden="true"
            className={checkingUpdates ? 'animate-spin' : ''}
          />
          <span>{checkingUpdates ? 'Updating…' : 'Update app'}</span>
        </button>

        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', lineHeight: 1.5 }}>
          Your phone&apos;s launcher caches the home screen icon separately. If the new icon doesn&apos;t appear after updating, download a backup above first, then remove and re-add MIRR to your Home Screen.
        </p>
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
                  className="glass-btn ghost-btn min-h-[48px] rounded-full px-4"
                  style={{ fontSize: 'var(--text-sm)' }}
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
                className="glass-btn ghost-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 font-medium"
                style={{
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
              className="glass-btn ghost-btn flex min-h-[48px] w-full items-center justify-center rounded-full px-5 font-medium"
              style={{ fontSize: 'var(--text-sm)' }}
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
