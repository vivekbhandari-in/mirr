import type { CSSProperties, ReactNode } from 'react';
import { DateStrip } from '../../components/DateStrip';
import { EchoCard } from '../../components/EchoCard';
import { TopBar } from '../../components/TopBar';
import { getDailyWhisper } from '../../data/whispers';
import { formatDisplayDate, getCurrentWeek, getTodayKey } from '../../services/date';
import type { EchoItem } from '../../services/echo';
import { RichPreview } from '../editor/RichPreview';

interface HomeViewProps {
  preferredName?: string;
  todayContent?: string;
  todayTags: readonly string[];
  todaySketchDataUrl?: string;
  echo?: EchoItem | null;
  entryDates?: ReadonlySet<string>;
  away?: boolean;
  showReminderNudge?: boolean;
  installPrompt?: ReactNode;
  onOpenCalendar: () => void;
  onOpenSettings: () => void;
  onSelectDate: (dateKey: string) => void;
  onStartWriting: () => void;
}

const EMPTY_DATES: ReadonlySet<string> = new Set();

function staggerStyle(delayMs: number): CSSProperties {
  return { '--stagger-delay': `${delayMs}ms` } as CSSProperties;
}

export function HomeView({
  preferredName,
  todayContent = '',
  todayTags,
  todaySketchDataUrl,
  echo = null,
  entryDates = EMPTY_DATES,
  away = false,
  showReminderNudge = false,
  installPrompt,
  onOpenCalendar,
  onOpenSettings,
  onSelectDate,
  onStartWriting,
}: HomeViewProps) {
  const displayName = preferredName?.trim() || 'you';
  const weekDays = getCurrentWeek();
  const todayKey = getTodayKey();
  const monthLabel = formatDisplayDate(todayKey, { month: 'long' });
  const yearLabel = formatDisplayDate(todayKey, { year: 'numeric' });
  const dailyWhisper = getDailyWhisper(todayKey);
  const hasTodayContent =
    todayContent.trim().length > 0 || Boolean(todaySketchDataUrl);

  return (
    <main
      aria-label="Home"
      className="mx-auto flex w-full max-w-[780px] flex-1 flex-col overflow-hidden"
    >
      {/* Soft stone top tray with "Hey, {name}" placed above December 2026 */}
      <div
        className="home-head flex flex-none flex-col gap-3 px-4 pt-3 pb-4 sm:px-6 md:px-8 md:pt-5"
        data-away={away}
      >
        {/* Cool animated greeting sitting calmly above the month row */}
        <div
          style={staggerStyle(0)}
          className="stagger-item flex items-center justify-center pt-1"
        >
          <h1
            aria-label={`Hey, ${displayName}`}
            className="flex flex-wrap items-baseline justify-center gap-x-1.5"
            style={{ fontSize: 'var(--text-lg)', lineHeight: 1.2 }}
          >
            <span className="greet-mask">
              <span
                className="greet-word font-serif-italic"
                style={{
                  ['--word-delay' as string]: '0ms',
                  color: 'var(--muted)',
                  fontWeight: 400,
                }}
              >
                Hey,
              </span>
            </span>
            <span className="greet-mask">
              <span
                className="greet-word font-semibold tracking-[-0.025em]"
                style={{
                  ['--word-delay' as string]: '85ms',
                  color: 'var(--ink)',
                }}
              >
                {displayName}
              </span>
            </span>
          </h1>
        </div>

        <div style={staggerStyle(35)} className="stagger-item">
          <TopBar
            centerTitle={monthLabel}
            centerSubtitle={yearLabel}
            activeTab="home"
            onToday={() => onSelectDate(todayKey)}
            onJournal={onOpenCalendar}
            onSettings={onOpenSettings}
          />
        </div>

        <div style={staggerStyle(65)} className="stagger-item">
          <DateStrip
            days={weekDays}
            entryDates={entryDates}
            selectedDate={todayKey}
            onSelectDate={onSelectDate}
          />
        </div>
      </div>

      {/* Rising crisp white paper sheet — NO scrollbar, clean read-only preview opening Editor on tap */}
      <section
        aria-label="Today's journal page"
        style={staggerStyle(100)}
        className="journal-sheet-surface no-scrollbar stagger-item flex min-h-0 flex-1 flex-col overflow-y-auto rounded-t-[32px] px-5 pt-3 pb-[110px] sm:px-7 md:mx-4 md:px-10 md:pb-[116px]"
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 flex-none rounded-full"
          style={{ backgroundColor: 'var(--line)' }}
        />

        {showReminderNudge && (
          <p
            className="font-serif-italic mb-3 text-center"
            style={{ color: 'var(--sage)', fontSize: 'var(--text-sm)' }}
          >
            Whenever you&apos;re ready, today&apos;s page is open.
          </p>
        )}

        {/* Single clickable reference card of today's page — opens full Editor page */}
        <button
          type="button"
          onClick={onStartWriting}
          aria-label={
            hasTodayContent
              ? `Edit note for ${formatDisplayDate(todayKey)}`
              : `Write note for ${formatDisplayDate(todayKey)}`
          }
          className="paper-note-btn group flex min-h-[260px] w-full flex-col gap-3 rounded-[24px] p-5 text-left sm:p-6"
          style={{
            backgroundColor: 'var(--card)',
            borderColor: 'var(--line)',
            boxShadow: 'var(--shadow-soft)',
          }}
        >
          <div
            className="flex w-full items-center justify-between gap-2 border-b pb-3"
            style={{ borderColor: 'var(--line)' }}
          >
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
              {formatDisplayDate(todayKey, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </span>
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
              {hasTodayContent ? 'Tap to edit' : 'Tap to write'}
            </span>
          </div>

          {todayTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {todayTags.map((tag) => (
                <span
                  key={tag}
                  className="tag-chip inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5"
                  style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--sage)' }}
                  />
                  {tag}
                </span>
              ))}
            </div>
          )}

          {hasTodayContent ? (
            <div className="pointer-events-none flex w-full flex-col gap-3">
              {todaySketchDataUrl && (
                <div
                  className="dot-grid-paper overflow-hidden rounded-[16px] border p-2"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <img
                    src={todaySketchDataUrl}
                    alt="Saved sketch for today"
                    className="sketch-ink-layer max-h-[180px] w-full object-contain"
                  />
                </div>
              )}
              {todayContent.trim().length > 0 && (
                <div className="line-clamp-8 overflow-hidden">
                  <RichPreview content={todayContent} />
                </div>
              )}
            </div>
          ) : (
            <p
              className="font-serif-italic py-8"
              style={{
                fontSize: 'var(--text-base)',
                color: 'var(--muted)',
                lineHeight: 1.8,
              }}
            >
              {dailyWhisper}
            </p>
          )}
        </button>

        {echo && (
          <div className="mt-5 flex-none">
            <EchoCard echo={echo} onOpen={onSelectDate} />
          </div>
        )}

        {installPrompt && <div className="mt-5 flex-none">{installPrompt}</div>}
      </section>
    </main>
  );
}
