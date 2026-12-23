import { PenLine } from 'lucide-react';

interface NoteCardProps {
  dateLabel: string;
  preview?: string;
  placeholder?: string;
  onClick: () => void;
}

export function NoteCard({
  dateLabel,
  preview,
  placeholder = "What's on your mind?",
  onClick,
}: NoteCardProps) {
  const hasPreview = Boolean(preview && preview.trim().length > 0);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={hasPreview ? `Edit note for ${dateLabel}` : `Write note for ${dateLabel}`}
      className="paper-note-btn group flex min-h-[260px] w-full flex-1 flex-col justify-between rounded-[24px] p-6 text-left sm:p-8 md:min-h-[340px]"
    >
      <div className="flex w-full min-w-0 flex-col gap-4">
        <div
          className="flex items-center justify-between gap-4 border-b pb-3.5"
          style={{ borderColor: 'var(--line)' }}
        >
          <span
            className="truncate"
            style={{
              fontSize: 'var(--text-sm)',
              color: 'var(--muted)',
              letterSpacing: '0.01em',
            }}
          >
            {dateLabel}
          </span>
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 flex-none rounded-full"
            style={{
              border: hasPreview ? '1px solid var(--ink)' : '1px solid var(--muted)',
              backgroundColor: hasPreview ? 'var(--ink)' : 'transparent',
            }}
          />
        </div>

        <p
          className={`whitespace-pre-wrap break-words ${
            hasPreview
              ? 'line-clamp-8 md:line-clamp-[10]'
              : 'font-serif-italic'
          }`}
          style={{
            fontSize: 'var(--text-base)',
            lineHeight: 1.85,
            color: hasPreview ? 'var(--ink)' : 'var(--muted)',
          }}
        >
          {hasPreview ? preview : placeholder}
        </p>
      </div>

      <div
        className="flex w-full items-center justify-end gap-2 pt-6"
        style={{ color: 'var(--muted)' }}
      >
        <span
          className="transition-opacity duration-200 group-hover:opacity-100"
          style={{
            fontSize: 'var(--text-sm)',
            opacity: hasPreview ? 0.72 : 0.85,
          }}
        >
          {hasPreview ? 'Tap to continue' : 'Tap to write'}
        </span>
        <PenLine
          size={17}
          strokeWidth={1.75}
          aria-hidden="true"
          className="note-pen-icon"
        />
      </div>
    </button>
  );
}
