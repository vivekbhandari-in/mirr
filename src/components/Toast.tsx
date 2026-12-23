interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  const visible = Boolean(message);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed left-1/2 z-[60] max-w-[calc(100%-32px)] truncate whitespace-nowrap rounded-full px-5 py-2.5 text-center"
      style={{
        bottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
        backgroundColor: 'var(--ink)',
        color: 'var(--bg)',
        fontSize: 'var(--text-sm)',
        fontWeight: 500,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate(-50%, 0)' : 'translate(-50%, 16px)',
        transition: 'opacity 320ms ease, transform 380ms var(--ease-sheet)',
        boxShadow: 'var(--shadow-nav)',
      }}
    >
      {message ?? ''}
    </div>
  );
}
