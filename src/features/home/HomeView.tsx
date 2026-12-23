import type { CSSProperties, ReactNode } from 'react';
import { CalendarDays, CircleUserRound } from 'lucide-react';
import { DateStrip } from '../../components/DateStrip';
import { NoteCard } from '../../components/NoteCard';
import { formatDisplayDate, getCurrentWeek, getGreeting, getTodayKey } from '../../services/date';

interface HomeViewProps {
  preferredName?: string;
  todayPreview?: string;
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
  todayPreview,
  entryDates = EMPTY_DATES,
  away = false,
  showReminderNudge = false,
  installPrompt,
  onOpenCalendar,
  onOpenSettings,
  onSelectDate,
  onStartWriting,
}: HomeViewProps) {
  const greeting = getGreeting();
  const displayName = preferredName?.trim() || 'you';
  const weekDays = getCurrentWeek();
  const todayKey = getTodayKey();
  const todayLabel = formatDisplayDate(todayKey);

  return (
    <main
      aria-label="Home"
      className="mx-auto flex w-full max-w-[660px] flex-1 flex-col gap-5 overflow-y-auto px-5 pt-4 pb-[112px] sm:gap-6 sm:px-6 md:justify-center md:gap-8 md:px-8 md:pt-8 md:pb-[124px]"
    >
      <div className="home-head flex flex-col gap-5 md:gap-7" data-away={away}>
        <header
          style={staggerStyle(0)}
          className="stagger-item grid grid-cols-[48px_1fr_48px] items-start text-center"
        >
          <button
            type="button"
            onClick={onOpenCalendar}
            aria-label="Calendar"
            className="ghost-btn flex items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--muted)' }}
          >
            <CalendarDays size={21} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <div className="flex min-w-0 flex-col items-center pt-0.5">
            <p
              style={{
                fontSize: 'var(--text-sm)',
                lineHeight: 1.3,
                color: 'var(--muted)',
              }}
            >
              {greeting}
            </p>
            <div className="relative flex flex-col items-center">
              <h1
                className="font-semibold tracking-[-0.02em]"
                style={{
                  fontSize: 'var(--text-lg)',
                  lineHeight: 1.25,
                  color: 'var(--ink)',
                }}
              >
                {displayName}
              </h1>
              <span
                aria-hidden="true"
                className="mirror-reflection pointer-events-none -mt-2 select-none font-semibold tracking-[-0.02em]"
                style={{
                  fontSize: 'var(--text-lg)',
                  lineHeight: 1.1,
                  color: 'var(--ink)',
                }}
              >
                {displayName}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className="ghost-btn flex items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--muted)' }}
          >
            <CircleUserRound size={22} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>

        <div style={staggerStyle(45)} className="stagger-item">
          <DateStrip
            days={weekDays}
            entryDates={entryDates}
            selectedDate={todayKey}
            onSelectDate={onSelectDate}
          />
        </div>
      </div>

      {showReminderNudge && (
        <button
          type="button"
          onClick={onStartWriting}
          style={{
            ...staggerStyle(80),
            color: 'var(--muted)',
            fontSize: 'var(--text-base)',
          }}
          className="stagger-item font-serif-italic ghost-btn flex min-h-[48px] w-full items-center justify-center rounded-[16px] border-0 bg-transparent px-4 text-center"
        >
          Whenever you&apos;re ready, today&apos;s page is open.
        </button>
      )}

      <div
        style={staggerStyle(showReminderNudge ? 120 : 90)}
        className="stagger-item flex flex-1 flex-col md:flex-none"
      >
        <NoteCard
          dateLabel={todayLabel}
          preview={todayPreview}
          onClick={onStartWriting}
        />
      </div>

      {installPrompt}
    </main>
  );
}
