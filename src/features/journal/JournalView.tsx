import { Lock, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TopBar } from '../../components/TopBar';
import { formatDisplayDate, getTodayKey } from '../../services/date';
import type { JournalEntry } from '../../services/db';
import { isEntrySealed } from '../../services/entries';
import { stripMarkdownForPreview } from '../editor/markdownFormat';
import { MonthCalendar } from './MonthCalendar';

interface JournalViewProps {
  entries: readonly JournalEntry[];
  entryDates: ReadonlySet<string>;
  onBack: () => void;
  onOpenSettings: () => void;
  onSelectDate: (dateKey: string) => void;
  onUnsealEntry?: (dateKey: string) => Promise<void>;
  onWriteToday: () => void;
  onDeleteEntry: (dateKey: string) => Promise<void>;
}

export function JournalView({
  entries,
  entryDates,
  onBack,
  onOpenSettings,
  onSelectDate,
  onUnsealEntry,
  onWriteToday,
  onDeleteEntry,
}: JournalViewProps) {
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });
  const [pendingDeleteDate, setPendingDeleteDate] = useState<string | null>(null);
  const [pendingUnsealEntry, setPendingUnsealEntry] = useState<JournalEntry | null>(null);
  const todayKey = getTodayKey();

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const entry of entries) {
      if (entry.tags) {
        for (const tag of entry.tags) set.add(tag);
      }
    }
    return Array.from(set).sort();
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (activeTag && !entry.tags?.includes(activeTag)) return false;
      if (!trimmed) return true;
      const sealed = isEntrySealed(entry, todayKey);
      if (!sealed && entry.content.toLowerCase().includes(trimmed)) return true;
      if (entry.date.includes(trimmed)) return true;
      return formatDisplayDate(entry.date).toLowerCase().includes(trimmed);
    });
  }, [entries, query, activeTag, todayKey]);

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

  const isFiltered = Boolean(query.trim() || activeTag);

  return (
    <main
      aria-label="Journal"
      className="no-scrollbar mx-auto flex w-full max-w-[780px] flex-1 flex-col gap-5 overflow-y-auto px-4 pt-3 pb-[112px] sm:px-6 md:pt-5 md:pb-[124px] lg:max-w-[1000px] lg:px-8"
    >
      <div style={{ ['--stagger-delay' as string]: '0ms' }} className="stagger-item">
        <TopBar
          leftMode="back"
          rightMode="profile"
          onLeft={onBack}
          onRight={onOpenSettings}
          centerContent={
            <h1
              className="font-semibold tracking-[-0.02em]"
              style={{ fontSize: 'var(--text-lg)', color: 'var(--ink)', lineHeight: 1.25 }}
            >
              Journal
            </h1>
          }
        />
      </div>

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
                borderColor: 'var(--glass-border)',
                boxShadow: 'var(--shadow-soft)',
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

          {availableTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
              <button
                type="button"
                data-active={activeTag === null}
                onClick={() => setActiveTag(null)}
                className="tag-chip h-9 min-h-[36px] rounded-full px-3"
                style={{ fontSize: 'var(--text-sm)' }}
              >
                All
              </button>
              {availableTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  data-active={activeTag === tag}
                  onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                  className="tag-chip h-9 min-h-[36px] rounded-full px-3"
                  style={{ fontSize: 'var(--text-sm)' }}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}

          {filteredEntries.length === 0 ? (
            <section
              className="paper-card stagger-item flex flex-col items-center gap-4 rounded-[24px] px-6 py-10 text-center"
              style={{ ['--stagger-delay' as string]: '90ms' }}
            >
              <p
                className="font-serif-italic"
                style={{ fontSize: 'var(--text-base)', color: 'var(--muted)' }}
              >
                {isFiltered
                  ? 'No page has those words. Try another.'
                  : 'Your first page is waiting.'}
              </p>
              {isFiltered ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveTag(null);
                  }}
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
                    color: 'var(--card)',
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
