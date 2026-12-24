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
      className="toast-pill pointer-events-none fixed left-1/2 z-[60] max-w-[calc(100%-32px)] truncate whitespace-nowrap rounded-full px-5 py-2.5 text-center"
      style={{
        bottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
        backgroundColor: 'var(--ink)',
        color: 'var(--card)',
        fontSize: 'var(--text-sm)',
        fontWeight: 500,
        opacity: visible ? 1 : 0,
        transform: visible
          ? 'translate3d(-50%, 0, 0) scale(1)'
          : 'translate3d(-50%, 10px, 0) scale(0.96)',
        boxShadow: 'var(--shadow-nav)',
      }}
    >
      {message ?? ''}
    </div>
  );
}
