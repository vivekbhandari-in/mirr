import { useState } from 'react';
import { MirrLogo } from '../../components/MirrLogo';
import { Sheet } from '../../components/Sheet';
import { MAX_NAME_LENGTH, validatePreferredName } from '../../services/settings';

interface WelcomeSheetProps {
  open: boolean;
  onComplete: (data: {
    preferredName: string;
    reminderEnabled: boolean;
    reminderTime: string;
  }) => void;
  onSkip: () => void;
}

export function WelcomeSheet({ open, onComplete, onSkip }: WelcomeSheetProps) {
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('20:00');

  const handleNameChange = (value: string) => {
    setName(value);
    setNameError(validatePreferredName(value));
  };

  const handleSubmit = () => {
    const error = validatePreferredName(name);
    if (error) {
      setNameError(error);
      return;
    }
    onComplete({
      preferredName: name.trim(),
      reminderEnabled,
      reminderTime,
    });
  };

  return (
    <Sheet
      open={open}
      label="Welcome to MIRR"
      zIndexClass="z-50"
      centered
      maxWidthClass="md:max-w-[460px]"
    >
      <div className="mx-auto flex w-full max-w-[360px] flex-col items-center gap-6 py-4 text-center">
        <div className="flex flex-col items-center">
          <MirrLogo size={74} className="mb-2" />
          <h1
            className="font-serif-display tracking-[-0.02em]"
            style={{ fontSize: '30px', lineHeight: 1.08, color: 'var(--ink)' }}
          >
            Mirr
          </h1>
          <span
            className="font-medium uppercase tracking-[0.18em]"
            style={{ fontSize: '10px', color: 'var(--muted)', marginTop: '2px' }}
          >
            journal
          </span>
          <p
            className="mt-3 font-medium tracking-[0.02em]"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
          >
            A quiet page, every day.
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 text-left">
          <div>
            <label htmlFor="welcome-name" className="sr-only">
              Your name
            </label>
            <input
              id="welcome-name"
              type="text"
              value={name}
              onChange={(event) => handleNameChange(event.target.value)}
              placeholder="What should we call you? (optional)"
              maxLength={MAX_NAME_LENGTH + 5}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'welcome-name-error' : undefined}
              className="field-control min-h-[50px] w-full rounded-[16px] px-4"
              style={{
                borderColor: nameError ? 'var(--ink)' : undefined,
                fontSize: 'var(--text-base)',
              }}
            />
            {nameError && (
              <p
                id="welcome-name-error"
                role="alert"
                className="mt-1.5 px-1"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
              >
                {nameError}
              </p>
            )}
          </div>

          {/* Keep onboarding focused on essential info; tuck optional nudge cleanly */}
          <details className="border-t pt-1" style={{ borderColor: 'var(--line)' }}>
            <summary
              className="flex min-h-[48px] cursor-pointer list-none items-center justify-between px-1"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
            >
              <span>Optional: gentle daily nudge</span>
              <span aria-hidden="true" className="accordion-icon">
                +
              </span>
            </summary>
            <div className="flex flex-col gap-2 px-1 pb-2">
              <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3">
                <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}>
                  Show nudge when I open MIRR
                </span>
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(event) => setReminderEnabled(event.target.checked)}
                  className="h-5 w-5 accent-[var(--ink)]"
                />
              </label>
              {reminderEnabled && (
                <div className="flex flex-col gap-1.5">
                  <label className="flex min-h-[48px] items-center justify-between gap-3">
                    <span style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
                      After time
                    </span>
                    <input
                      type="time"
                      value={reminderTime}
                      onChange={(event) => setReminderTime(event.target.value)}
                      className="field-control min-h-[48px] rounded-[14px] px-3"
                      style={{ fontSize: 'var(--text-sm)' }}
                    />
                  </label>
                  <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', lineHeight: 1.45 }}>
                    Web apps without a server can&apos;t notify while closed. Calendar export is in Settings.
                  </p>
                </div>
              )}
            </div>
          </details>
        </div>

        <div className="flex w-full flex-col gap-2">
          <button
            type="button"
            onClick={handleSubmit}
            className="primary-pill-btn min-h-[54px] w-full rounded-full px-6 font-medium"
            style={{ fontSize: 'var(--text-base)' }}
          >
            Start journaling
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="ghost-btn min-h-[48px] w-full rounded-full border-0 bg-transparent px-6"
            style={{
              color: 'var(--muted)',
              fontSize: 'var(--text-sm)',
            }}
          >
            Skip for now
          </button>
        </div>

        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
          No account. Your words stay in this browser.
        </p>
      </div>
    </Sheet>
  );
}
