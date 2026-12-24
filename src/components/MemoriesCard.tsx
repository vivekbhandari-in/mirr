import { ArrowUpRight } from 'lucide-react';
import { stripMarkdownForPreview } from '../features/editor/markdownFormat';
import { formatDisplayDate } from '../services/date';
import type { JournalEntry } from '../services/db';
import type { EchoItem } from '../services/echo';

interface MemoriesCardProps {
  echo?: EchoItem | null;
  recentEntries: readonly JournalEntry[];
  onOpen: (dateKey: string) => void;
  onSeeAll: () => void;
}

interface MemoryRow {
  entry: JournalEntry;
  metaLabel: string;
  isEcho: boolean;
}

/**
 * Single unified "Memories" card combining any active Echo and up to 2 recent
 * past entries with hairline dividers and crisp single-line truncated excerpts.
 * Renders nothing when no past entries exist.
 */
export function MemoriesCard({
  echo = null,
  recentEntries,
  onOpen,
  onSeeAll,
}: MemoriesCardProps) {
  const rows: MemoryRow[] = [];

  if (echo) {
    const shortDate = formatDisplayDate(echo.entry.date, {
      day: 'numeric',
      month: 'short',
    });
    rows.push({
      entry: echo.entry,
      metaLabel: `${echo.label} · ${shortDate}`,
      isEcho: true,
    });
  }

  for (const entry of recentEntries) {
    const shortDate = formatDisplayDate(entry.date, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const tag = entry.tags?.[0];
    rows.push({
      entry,
      metaLabel: tag ? `${shortDate} · ${tag}` : shortDate,
      isEcho: false,
    });
  }

  if (rows.length === 0) return null;

  return (
    <section
      aria-label="Memories"
      style={{ ['--stagger-delay' as string]: '120ms' }}
      className="paper-card stagger-item flex w-full flex-none flex-col overflow-hidden rounded-[24px]"
    >
      <div
        className="flex items-center justify-between border-b px-5 py-2.5"
        style={{ borderColor: 'var(--line)' }}
      >
        <h2
          className="font-medium tracking-[0.01em]"
          style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
        >
          Memories
        </h2>
        <button
          type="button"
          onClick={onSeeAll}
          className="ghost-btn -mr-2 flex h-8 min-h-[32px] min-w-0 items-center rounded-full border-0 bg-transparent px-2.5 font-medium"
          style={{ fontSize: 'var(--text-sm)', color: 'var(--sage)' }}
        >
          See all
        </button>
      </div>

      <ul className="flex flex-col">
        {rows.map((row, index) => {
          const excerpt =
            stripMarkdownForPreview(row.entry.content) ||
            (row.entry.sketchDataUrl ? 'Sketch page' : '');

          return (
            <li
              key={row.entry.id}
              className={index > 0 ? 'border-t' : ''}
              style={index > 0 ? { borderColor: 'var(--line)' } : undefined}
            >
              <button
                type="button"
                onClick={() => onOpen(row.entry.date)}
                aria-label={
                  row.isEcho
                    ? `Read echo from ${row.metaLabel}`
                    : `Open entry from ${row.metaLabel}`
                }
                className="list-row-btn flex w-full items-center gap-3 rounded-none border-0 bg-transparent px-5 py-3 text-left"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span
                    className="flex items-center gap-1.5 truncate"
                    style={{
                      fontSize: 'var(--text-sm)',
                      color: row.isEcho ? 'var(--sage)' : 'var(--muted)',
                      fontWeight: row.isEcho ? 500 : 400,
                    }}
                  >
                    <span className="truncate">{row.metaLabel}</span>
                  </span>
                  <span
                    className="font-serif-italic block w-full truncate"
                    style={{
                      fontSize: 'var(--text-base)',
                      color: 'var(--ink)',
                      lineHeight: 1.4,
                    }}
                  >
                    {excerpt}
                  </span>
                </div>

                {row.entry.sketchDataUrl ? (
                  <span
                    aria-hidden="true"
                    className="dot-grid-paper flex h-11 w-11 flex-none items-center justify-center overflow-hidden rounded-[12px] border p-1"
                    style={{ borderColor: 'var(--glass-border)' }}
                  >
                    <img
                      src={row.entry.sketchDataUrl}
                      alt=""
                      className="sketch-ink-layer h-full w-full object-contain"
                    />
                  </span>
                ) : (
                  <ArrowUpRight
                    size={15}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="flex-none"
                    style={{ color: 'var(--muted)' }}
                  />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
