import { ChevronLeft, Lock, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { stripMarkdownForPreview } from '../editor/markdownFormat';
import { formatDisplayDate, getTodayKey } from '../../services/date';
import type { JournalEntry } from '../../services/db';
import { isEntrySealed } from '../../services/entries';
import { MonthCalendar } from './MonthCalendar';

interface JournalViewProps {
  entries: readonly JournalEntry[];
  entryDates: ReadonlySet<string>;
  onBack: () => void;
  onSelectDate: (dateKey: string) => void;
  onUnsealEntry?: (dateKey: string) => Promise<void>;
  onWriteToday: () => void;
  onDeleteEntry: (dateKey: string) => Promise<void>;
}

export function JournalView({
  entries,
  entryDates,
  onBack,
  onSelectDate,
  onUnsealEntry,
  onWriteToday,
  onDeleteEntry,
}: JournalViewProps) {
  const [query, setQuery] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });
  const [pendingDeleteDate, setPendingDeleteDate] = useState<string | null>(null);
  const [pendingUnsealEntry, setPendingUnsealEntry] = useState<JournalEntry | null>(null);
  const todayKey = getTodayKey();

  const filteredEntries = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return entries;
    return entries.filter((entry) => {
      const sealed = isEntrySealed(entry, todayKey);
      if (!sealed && entry.content.toLowerCase().includes(trimmed)) return true;
      if (entry.date.includes(trimmed)) return true;
      return formatDisplayDate(entry.date).toLowerCase().includes(trimmed);
    });
  }, [entries, query, todayKey]);

  const handlePrevMonth = () => {
    setCalendarMonth((prev) => {
      const nextDate = new Date(prev.year, prev.monthIndex - 1, 1);
      return { year: nextDate.getFullYear(), monthIndex: nextDate.getMonth() };
    });
  };

  const handleNextMonth = () => {
    setCalendarMonth((prev) => {
      const nextDate = new Date(prev.year, prev.monthIndex + 1, 1);
      return { year: nextDate.getFullYear(), monthIndex: nextDate.getMonth() };
    });
  };

  const handleEntryClick = (entry: JournalEntry) => {
    if (isEntrySealed(entry, todayKey)) {
      setPendingUnsealEntry(entry);
      return;
    }
    onSelectDate(entry.date);
  };

  const handleCalendarSelect = (dateKey: string) => {
    const matching = entries.find((e) => e.date === dateKey);
    if (matching && isEntrySealed(matching, todayKey)) {
      setPendingUnsealEntry(matching);
      return;
    }
    onSelectDate(dateKey);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteDate) return;
    const target = pendingDeleteDate;
    setPendingDeleteDate(null);
    await onDeleteEntry(target);
  };

  const handleConfirmUnseal = async () => {
    if (!pendingUnsealEntry) return;
    const target = pendingUnsealEntry;
    setPendingUnsealEntry(null);
    if (onUnsealEntry) {
      await onUnsealEntry(target.date);
    }
    onSelectDate(target.date);
  };

  return (
    <main
      aria-label="Journal"
      className="mx-auto flex w-full max-w-[660px] flex-1 flex-col gap-5 overflow-y-auto px-5 pt-4 pb-[112px] sm:px-6 md:pt-8 md:pb-[124px] lg:max-w-[960px] lg:px-8"
    >
      <header
        style={{ ['--stagger-delay' as string]: '0ms' }}
        className="stagger-item grid grid-cols-[48px_1fr_48px] items-center text-center"
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="ghost-btn flex items-center justify-center rounded-full border-0 bg-transparent"
        >
          <ChevronLeft size={22} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <h1
          className="font-semibold tracking-[-0.02em]"
          style={{ fontSize: 'var(--text-lg)', lineHeight: 1.3 }}
        >
          Journal
        </h1>
        <span aria-hidden="true" />
      </header>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[360px_1fr] lg:gap-6">
        <div
          style={{ ['--stagger-delay' as string]: '45ms' }}
          className="stagger-item lg:sticky lg:top-2"
        >
          <MonthCalendar
            year={calendarMonth.year}
            monthIndex={calendarMonth.monthIndex}
            entryDates={entryDates}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            onSelectDate={handleCalendarSelect}
          />
        </div>

        <div
          style={{ ['--stagger-delay' as string]: '80ms' }}
          className="stagger-item flex min-w-0 flex-col gap-3"
        >
          <div className="relative">
            <Search
              size={18}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2"
              style={{ color: 'var(--muted)' }}
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search your pages"
              aria-label="Search your pages"
              className="min-h-[48px] w-full rounded-[16px] border py-0 pr-12 pl-11 outline-none"
              style={{
                backgroundColor: 'var(--card)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
                fontSize: 'var(--text-base)',
              }}
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="ghost-btn absolute top-1/2 right-0 flex -translate-y-1/2 items-center justify-center rounded-full border-0 bg-transparent"
                style={{ color: 'var(--muted)' }}
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          {filteredEntries.length === 0 ? (
            <section
              className="paper-card stagger-item flex flex-col items-center gap-4 rounded-[24px] px-6 py-10 text-center"
              style={{ ['--stagger-delay' as string]: '90ms' }}
            >
              <p
                className="font-serif-italic"
                style={{ fontSize: 'var(--text-base)', color: 'var(--muted)' }}
              >
                {query.trim()
                  ? 'No page has those words. Try another.'
                  : 'Your first page is waiting.'}
              </p>
              {query.trim() ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="ghost-btn min-h-[48px] rounded-full border px-6 font-medium"
                  style={{
                    borderColor: 'var(--line)',
                    backgroundColor: 'transparent',
                    color: 'var(--ink)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  Clear search
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onWriteToday}
                  className="min-h-[50px] rounded-full border-0 px-7 font-medium"
                  style={{
                    backgroundColor: 'var(--ink)',
                    color: 'var(--bg)',
                    fontSize: 'var(--text-base)',
                  }}
                >
                  Write today&apos;s page
                </button>
              )}
            </section>
          ) : (
            <ul className="grid grid-cols-1 gap-2.5">
              {filteredEntries.map((entry) => {
                const sealed = isEntrySealed(entry, todayKey);
                return (
                  <li
                    key={entry.id}
                    className="paper-card list-row-btn flex items-center gap-1 rounded-[20px] pr-2 transition-colors duration-200"
                  >
                    <button
                      type="button"
                      onClick={() => handleEntryClick(entry)}
                      className="flex min-w-0 flex-1 flex-col items-start justify-center rounded-[20px] border-0 bg-transparent px-5 py-3.5 text-left"
                    >
                      <span
                        className="flex items-center gap-1.5"
                        style={{
                          fontSize: 'var(--text-sm)',
                          color: 'var(--muted)',
                        }}
                      >
                        {sealed && <Lock size={13} strokeWidth={1.75} aria-hidden="true" />}
                        <span>{formatDisplayDate(entry.date)}</span>
                      </span>
                      <span
                        className={`mt-0.5 w-full truncate ${sealed ? 'font-serif-italic' : ''}`}
                        style={{
                          fontSize: 'var(--text-base)',
                          color: sealed ? 'var(--muted)' : 'var(--ink)',
                        }}
                      >
                        {sealed && entry.sealedUntil
                          ? `Sealed until ${formatDisplayDate(entry.sealedUntil, {
                              day: 'numeric',
                              month: 'long',
                            })}`
                          : stripMarkdownForPreview(entry.content) ||
                            (entry.sketchDataUrl ? 'Sketch page' : '')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteDate(entry.date)}
                      aria-label={`Delete entry for ${formatDisplayDate(entry.date)}`}
                      className="ghost-btn flex flex-none items-center justify-center rounded-full border-0 bg-transparent"
                      style={{ color: 'var(--muted)' }}
                    >
                      <Trash2 size={17} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={pendingDeleteDate !== null}
        message="Delete this page? This can't be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDeleteDate(null)}
      />

      <ConfirmDialog
        open={pendingUnsealEntry !== null}
        message={
          pendingUnsealEntry?.sealedUntil
            ? `This page is sealed until ${formatDisplayDate(pendingUnsealEntry.sealedUntil, { day: 'numeric', month: 'long' })}. Open it early?`
            : 'Open this sealed page early?'
        }
        confirmLabel="Open early"
        cancelLabel="Keep sealed"
        onConfirm={() => void handleConfirmUnseal()}
        onCancel={() => setPendingUnsealEntry(null)}
      />
    </main>
  );
}
