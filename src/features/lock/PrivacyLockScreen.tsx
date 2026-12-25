import { Delete } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface PrivacyLockScreenProps {
  mode: 'unlock' | 'setup';
  title?: string;
  subtitle?: string;
  onSubmitPin: (pin: string) => Promise<boolean>;
  onCancel?: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function PrivacyLockScreen({
  mode,
  title,
  subtitle,
  onSubmitPin,
  onCancel,
}: PrivacyLockScreenProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [checking, setChecking] = useState(false);
  const submitTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
      }
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  const heading = title ?? (mode === 'setup' ? 'Choose a 4-digit passcode' : 'MIRR');
  const caption =
    subtitle ??
    (mode === 'setup'
      ? 'Keeps casual glances out on this device.'
      : 'Enter your passcode to open your pages.');

  const submit = useCallback(
    async (pin: string) => {
      setChecking(true);
      try {
        const ok = await onSubmitPin(pin);
        if (!ok) {
          setError(mode === 'setup' ? 'Try four digits.' : 'Wrong passcode. Try again.');
          setShaking(true);
          setDigits('');
          if (shakeTimerRef.current !== null) {
            window.clearTimeout(shakeTimerRef.current);
          }
          shakeTimerRef.current = window.setTimeout(() => {
            shakeTimerRef.current = null;
            setShaking(false);
          }, 360);
        } else {
          setDigits('');
          setError(null);
        }
      } finally {
        setChecking(false);
      }
    },
    [mode, onSubmitPin],
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (checking) return;
      setError(null);
      setDigits((prev) => {
        if (prev.length >= 4) return prev;
        const next = `${prev}${digit}`;
        if (next.length === 4) {
          if (submitTimerRef.current !== null) {
            window.clearTimeout(submitTimerRef.current);
          }
          submitTimerRef.current = window.setTimeout(() => {
            submitTimerRef.current = null;
            void submit(next);
          }, 90);
        }
        return next;
      });
    },
    [checking, submit],
  );

  const backspace = useCallback(() => {
    if (checking) return;
    setError(null);
    setDigits((prev) => prev.slice(0, -1));
  }, [checking]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) {
        event.preventDefault();
        appendDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        backspace();
      } else if (event.key === 'Escape' && onCancel) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, backspace, onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'setup' ? 'Set passcode lock' : 'Unlock MIRR'}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center px-6 py-8 text-center"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      <div className="flex w-full max-w-[300px] flex-col items-center gap-6">
        <div className="flex flex-col items-center gap-1.5">
          <h1
            className="font-semibold tracking-[-0.02em]"
            style={{ fontSize: 'var(--text-lg)', color: 'var(--ink)' }}
          >
            {heading}
          </h1>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
            {caption}
          </p>
        </div>

        <div
          aria-label={`${digits.length} of 4 digits entered`}
          className={`flex items-center gap-4 py-1 ${shaking ? 'pin-shake' : ''}`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <span
                key={idx}
                aria-hidden="true"
                className="block h-3.5 w-3.5 rounded-full transition-transform duration-150"
                style={{
                  border: '1.5px solid var(--ink)',
                  backgroundColor: filled ? 'var(--ink)' : 'transparent',
                  transform: filled ? 'scale(1.12)' : 'scale(1)',
                }}
              />
            );
          })}
        </div>

        <div className="min-h-[22px]">
          {error && (
            <p
              role="alert"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
            >
              {error}
            </p>
          )}
        </div>

        <div className="grid w-full grid-cols-3 gap-3">
          {KEYS.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              className="glass-btn ghost-btn flex h-16 min-h-[64px] w-full items-center justify-center rounded-full font-medium tabular-nums"
              style={{ fontSize: 'var(--text-lg)' }}
            >
              {digit}
            </button>
          ))}

          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="ghost-btn flex h-16 min-h-[64px] w-full items-center justify-center rounded-full border-0 bg-transparent"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
            >
              Cancel
            </button>
          ) : (
            <span aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={() => appendDigit('0')}
            className="glass-btn ghost-btn flex h-16 min-h-[64px] w-full items-center justify-center rounded-full font-medium tabular-nums"
            style={{ fontSize: 'var(--text-lg)' }}
          >
            0
          </button>

          <button
            type="button"
            onClick={backspace}
            aria-label="Delete digit"
            className="ghost-btn flex h-16 min-h-[64px] w-full items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--muted)' }}
          >
            <Delete size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
