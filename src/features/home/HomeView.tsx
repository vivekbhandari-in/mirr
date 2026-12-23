import type { CSSProperties, ReactNode } from 'react';
import { DateStrip } from '../../components/DateStrip';
import { EchoCard } from '../../components/EchoCard';
import { TagBar } from '../../components/TagBar';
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
  onStartDrawing: () => void;
  onToggleCheckbox: (lineIndex: number) => void;
  onTagsChange: (nextTags: string[]) => void;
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
  onStartDrawing,
  onToggleCheckbox,
  onTagsChange,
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
      {/* Soft stone top tray matching reference photo */}
      <div
        className="home-head flex flex-none flex-col gap-3 px-4 pt-3 pb-4 sm:px-6 md:px-8 md:pt-5"
        data-away={away}
      >
        <div style={staggerStyle(0)} className="stagger-item">
          <TopBar
            centerTitle={monthLabel}
            centerSubtitle={yearLabel}
            activeTab="home"
            onToday={() => onSelectDate(todayKey)}
            onJournal={onOpenCalendar}
            onSettings={onOpenSettings}
          />
        </div>

        <div style={staggerStyle(40)} className="stagger-item">
          <DateStrip
            days={weekDays}
            entryDates={entryDates}
            selectedDate={todayKey}
            onSelectDate={onSelectDate}
          />
        </div>
      </div>

      {/* Rising crisp white paper sheet with rounded-t-[32px] & subtle grab handle */}
      <section
        aria-label="Today's journal page"
        style={staggerStyle(80)}
        className="journal-sheet-surface stagger-item flex min-h-0 flex-1 flex-col overflow-y-auto rounded-t-[32px] px-5 pt-3 pb-[110px] sm:px-7 md:mx-4 md:px-10 md:pb-[116px]"
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 flex-none rounded-full"
          style={{ backgroundColor: 'var(--line)' }}
        />

        <div className="mb-4 flex-none">
          <TagBar tags={todayTags} onChange={onTagsChange} />
        </div>

        {/* Signature animated "Hey, {name}" heading right on the paper */}
        <div className="mb-4 flex-none">
          <h1
            aria-label={`Hey, ${displayName}`}
            className="flex flex-wrap items-baseline gap-x-1.5"
            style={{ fontSize: 'var(--text-lg)', lineHeight: 1.25 }}
          >
            <span className="greet-mask">
              <span
                className="greet-word font-serif-italic"
                style={{
                  ['--word-delay' as string]: '60ms',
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
                  ['--word-delay' as string]: '140ms',
                  color: 'var(--ink)',
                }}
              >
                {displayName}
              </span>
            </span>
          </h1>
          <p
            className="mt-0.5"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
          >
            {formatDisplayDate(todayKey, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </p>
        </div>

        {showReminderNudge && (
          <button
            type="button"
            onClick={onStartWriting}
            className="font-serif-italic mb-3 flex min-h-[44px] w-full items-center justify-start rounded-[14px] border-0 bg-transparent px-0 text-left"
            style={{ color: 'var(--sage)', fontSize: 'var(--text-base)' }}
          >
            Whenever you&apos;re ready, today&apos;s page is open.
          </button>
        )}

        {/* Live paper content — click empty area to write, checkboxes toggle right here */}
        {hasTodayContent ? (
          <div className="flex flex-col gap-3">
            <RichPreview
              content={todayContent}
              sketchDataUrl={todaySketchDataUrl}
              onToggleCheckbox={onToggleCheckbox}
              onEditSketch={onStartDrawing}
              onSwitchToWrite={onStartWriting}
            />
            <button
              type="button"
              onClick={onStartWriting}
              aria-label={`Edit note for ${formatDisplayDate(todayKey)}`}
              className="ghost-btn mt-1 flex min-h-[48px] w-fit items-center rounded-full border px-5"
              style={{
                borderColor: 'var(--line)',
                backgroundColor: 'transparent',
                color: 'var(--muted)',
                fontSize: 'var(--text-sm)',
              }}
            >
              Tap to continue
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onStartWriting}
            aria-label={`Write note for ${formatDisplayDate(todayKey)}`}
            className="flex min-h-[220px] flex-1 flex-col items-start justify-start rounded-[20px] border-0 bg-transparent px-0 py-2 text-left"
          >
            <span
              className="font-serif-italic"
              style={{ fontSize: 'var(--text-base)', color: 'var(--muted)', lineHeight: 1.85 }}
            >
              {dailyWhisper}
            </span>
            <span
              className="mt-4 rounded-full border px-4 py-1.5"
              style={{
                borderColor: 'var(--line)',
                fontSize: 'var(--text-sm)',
                color: 'var(--muted)',
              }}
            >
              Tap to write
            </span>
          </button>
        )}

        {echo && (
          <div className="mt-6 flex-none border-t pt-5" style={{ borderColor: 'var(--line)' }}>
            <EchoCard echo={echo} onOpen={onSelectDate} />
          </div>
        )}

        {installPrompt && <div className="mt-5 flex-none">{installPrompt}</div>}
      </section>
    </main>
  );
}
