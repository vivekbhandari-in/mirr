import { useEffect, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClose={() => {
        if (open) onCancel();
      }}
      className="confirm-dialog m-auto mb-5 w-[min(420px,calc(100%-32px))] rounded-[24px] border p-6 md:mb-auto"
      style={{
        backgroundColor: 'var(--card)',
        borderColor: 'var(--glass-border)',
        color: 'var(--ink)',
        boxShadow: 'var(--glass-rim), var(--shadow-nav)',
      }}
    >
      <p
        style={{
          fontSize: 'var(--text-base)',
          lineHeight: 1.55,
          color: 'var(--ink)',
        }}
      >
        {message}
      </p>
      <div className="mt-5 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="glass-btn ghost-btn rounded-full px-5 font-medium"
          style={{ fontSize: 'var(--text-sm)' }}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="primary-pill-btn rounded-full px-6 font-medium"
          style={{ fontSize: 'var(--text-sm)' }}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
