import { ArrowUpRight } from 'lucide-react';
import { stripMarkdownForPreview } from '../features/editor/markdownFormat';
import { formatDisplayDate } from '../services/date';
import type { EchoItem } from '../services/echo';

interface EchoCardProps {
  echo: EchoItem;
  onOpen: (dateKey: string) => void;
}

export function EchoCard({ echo, onOpen }: EchoCardProps) {
  const shortDate = formatDisplayDate(echo.entry.date, {
    day: 'numeric',
    month: 'long',
  });

  return (
    <button
      type="button"
      onClick={() => onOpen(echo.entry.date)}
      aria-label={`Read echo from ${echo.label}, ${shortDate}`}
      className="paper-note-btn group flex w-full flex-col gap-2 rounded-[22px] px-5 py-4 text-left sm:px-6"
    >
      <div className="flex w-full items-center justify-between gap-3">
        <span
          style={{
            fontSize: 'var(--text-sm)',
            color: 'var(--muted)',
          }}
        >
          {echo.label} · {shortDate}
        </span>
        <ArrowUpRight
          size={15}
          strokeWidth={1.75}
          aria-hidden="true"
          className="note-pen-icon flex-none"
          style={{ color: 'var(--muted)' }}
        />
      </div>
      <p
        className="font-serif-italic line-clamp-2 break-words"
        style={{
          fontSize: 'var(--text-base)',
          color: 'var(--ink)',
          lineHeight: 1.55,
        }}
      >
        {stripMarkdownForPreview(echo.entry.content)}
      </p>
    </button>
  );
}
