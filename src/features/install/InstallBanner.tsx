import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';

interface InstallBannerProps {
  isIos: boolean;
  hasNativePrompt: boolean;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onLater: () => void;
  onDontShowAgain: () => void;
}

export function InstallBanner({
  isIos,
  hasNativePrompt,
  onInstall,
  onLater,
  onDontShowAgain,
}: InstallBannerProps) {
  const [showSteps, setShowSteps] = useState(false);

  const handlePrimaryClick = async () => {
    if (hasNativePrompt) {
      await onInstall();
      return;
    }
    setShowSteps((prev) => !prev);
  };

  return (
    <aside
      aria-label="Install MIRR app"
      className="paper-card stagger-item rounded-[24px] p-4 sm:p-5"
      style={{ ['--stagger-delay' as string]: '140ms' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-10 w-10 flex-none items-center justify-center rounded-full border"
            style={{
              borderColor: 'var(--line)',
              color: 'var(--ink)',
              backgroundColor: 'var(--bg)',
            }}
          >
            <Smartphone size={18} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p
              className="font-medium tracking-[-0.01em]"
              style={{ fontSize: 'var(--text-base)', color: 'var(--ink)', lineHeight: 1.35 }}
            >
              Add MIRR to your phone
            </p>
            <p
              className="mt-0.5"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', lineHeight: 1.45 }}
            >
              Open it like an app, even offline.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLater}
          aria-label="Dismiss for now"
          className="ghost-btn -mt-1 -mr-1 flex flex-none items-center justify-center rounded-full border-0 bg-transparent"
          style={{ color: 'var(--muted)' }}
        >
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {showSteps && !hasNativePrompt && (
        <div
          className="mt-3 rounded-[16px] border px-4 py-3"
          style={{
            borderColor: 'var(--line)',
            backgroundColor: 'var(--bg)',
            fontSize: 'var(--text-sm)',
            color: 'var(--ink)',
            lineHeight: 1.55,
          }}
        >
          {isIos ? (
            <p className="flex flex-wrap items-center gap-1.5">
              <span>Tap</span>
              <Share size={15} strokeWidth={1.75} aria-label="Share" />
              <span>
                <strong>Share</strong>, then choose <strong>Add to Home Screen</strong>.
              </span>
            </p>
          ) : (
            <p className="flex flex-wrap items-center gap-1.5">
              <span>Tap</span>
              <MoreVertical size={15} strokeWidth={1.75} aria-label="Menu" />
              <span>
                your browser menu, then choose <strong>Install app</strong> or{' '}
                <strong>Add to Home screen</strong>.
              </span>
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handlePrimaryClick()}
          className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full border-0 px-5 font-medium whitespace-nowrap"
          style={{
            backgroundColor: 'var(--ink)',
            color: 'var(--bg)',
            fontSize: 'var(--text-sm)',
          }}
        >
          {hasNativePrompt ? (
            <>
              <Download size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Install app</span>
            </>
          ) : (
            <span>{showSteps ? 'Hide steps' : 'How to install'}</span>
          )}
        </button>

        <button
          type="button"
          onClick={onLater}
          className="ghost-btn min-h-[48px] rounded-full border px-4 whitespace-nowrap"
          style={{
            borderColor: 'var(--line)',
            backgroundColor: 'transparent',
            color: 'var(--ink)',
            fontSize: 'var(--text-sm)',
          }}
        >
          Later
        </button>
      </div>

      <div className="mt-1 flex justify-center">
        <button
          type="button"
          onClick={onDontShowAgain}
          className="ghost-btn min-h-[48px] rounded-full border-0 bg-transparent px-4"
          style={{
            color: 'var(--muted)',
            fontSize: 'var(--text-sm)',
          }}
        >
          Don&apos;t show again
        </button>
      </div>
    </aside>
  );
}
