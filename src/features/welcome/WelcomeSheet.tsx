import { useState } from 'react';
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
          <h1
            className="font-semibold tracking-[-0.02em]"
            style={{ fontSize: 'var(--text-lg)', lineHeight: 1.25 }}
          >
            MIRR
          </h1>
          <span
            aria-hidden="true"
            className="mirror-reflection pointer-events-none -mt-2 select-none font-semibold tracking-[-0.02em]"
            style={{ fontSize: 'var(--text-lg)', lineHeight: 1.1 }}
          >
            MIRR
          </span>
          <p
            className="font-serif-italic mt-3"
            style={{ fontSize: 'var(--text-base)', color: 'var(--muted)' }}
          >
            Meet yourself on every page.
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
              className="min-h-[50px] w-full rounded-[16px] border px-4 outline-none transition-colors duration-200"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: nameError ? 'var(--ink)' : 'var(--line)',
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
                      className="min-h-[48px] rounded-[14px] border px-3"
                      style={{
                        borderColor: 'var(--line)',
                        backgroundColor: 'var(--bg)',
                        fontSize: 'var(--text-sm)',
                      }}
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
            className="min-h-[54px] w-full rounded-full border-0 px-6 font-medium"
            style={{
              backgroundColor: 'var(--ink)',
              color: 'var(--bg)',
              fontSize: 'var(--text-base)',
            }}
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
