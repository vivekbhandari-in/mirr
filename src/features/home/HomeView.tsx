import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DateStrip } from '../../components/DateStrip';
import { EchoCard } from '../../components/EchoCard';
import { TopBar } from '../../components/TopBar';
import { getDailyWhisper } from '../../data/whispers';
import { formatDisplayDate, getCurrentWeek, getTodayKey } from '../../services/date';
import type { BlockAnnotationRecord } from '../../services/db';
import type { EchoItem } from '../../services/echo';
import { RichPreview } from '../editor/RichPreview';

interface HomeViewProps {
  preferredName?: string;
  todayContent?: string;
  todayTags: readonly string[];
  todaySketchDataUrl?: string;
  todaySketchPosition?: 'top' | 'bottom';
  todayAnnotationDataUrl?: string;
  todayBlockAnnotations?: readonly BlockAnnotationRecord[];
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
  todaySketchPosition = 'top',
  todayAnnotationDataUrl,
  todayBlockAnnotations,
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
  const monthLabel = formatDisplayDate(todayKey, { month: 'long', year: 'numeric' });
  const dailyWhisper = getDailyWhisper(todayKey);
  const hasTodayText = todayContent.trim().length > 0;
  const hasTodayContent =
    hasTodayText || Boolean(todaySketchDataUrl) || Boolean(todayAnnotationDataUrl);

  // Subtle Control-Center pull-up gesture on the top shade's grab bar
  const [shadeDragY, setShadeDragY] = useState<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);

  const handleShadeGrabStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    dragStartYRef.current = event.clientY;
    setShadeDragY(0);

    const handleMove = (moveEvent: PointerEvent) => {
      if (dragStartYRef.current === null) return;
      const delta = moveEvent.clientY - dragStartYRef.current;
      // Allow upward drag freely; damp downward pull past top edge
      const damped = delta > 0 ? Math.min(24, delta * 0.28) : Math.max(-180, delta);
      setShadeDragY(damped);
    };

    const handleUp = (upEvent: PointerEvent) => {
      const startY = dragStartYRef.current;
      dragStartYRef.current = null;
      setShadeDragY(null);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      if (startY !== null && upEvent.clientY - startY < -48) {
        onStartWriting();
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const doodlePreview = todaySketchDataUrl ? (
    <div
      className="dot-grid-paper flex w-full items-center justify-center overflow-hidden rounded-[12px] border p-1.5"
      style={{ borderColor: 'var(--line)' }}
    >
      <img
        src={todaySketchDataUrl}
        alt="Saved doodle preview"
        className="sketch-ink-layer max-h-[130px] w-auto max-w-full object-contain"
      />
    </div>
  ) : null;

  const textPreview =
    hasTodayText || todayAnnotationDataUrl ? (
      <div className="relative w-full min-w-0 overflow-hidden">
        {hasTodayText && (
          <RichPreview
            content={todayContent}
            blockAnnotations={todayBlockAnnotations}
          />
        )}
        {todayAnnotationDataUrl && (
          <img
            src={todayAnnotationDataUrl}
            alt="Highlights and ink over text"
            className="annotation-canvas pointer-events-none absolute inset-0 h-full w-full object-contain"
          />
        )}
      </div>
    ) : null;

  return (
    <main
      aria-label="Home"
      className="mx-auto flex w-full max-w-[760px] flex-1 flex-col overflow-hidden"
    >
      {/* Top curved Control-Center shade: holds navbar, month & week strip;
          slides UP off-screen when writing and glides back DOWN on Back. */}
      <header
        aria-label="Journal overview shade"
        data-away={away}
        data-dragging={shadeDragY !== null}
        style={
          shadeDragY !== null
            ? { transform: `translate3d(0, ${shadeDragY}px, 0)` }
            : undefined
        }
        className="top-shade relative z-10 flex flex-none flex-col gap-3 rounded-b-[36px] px-4 pt-4 pb-2.5 sm:px-6 md:mx-4 md:px-8 md:pt-6"
      >
        <div style={staggerStyle(0)} className="stagger-item">
          <TopBar
            leftMode="calendar"
            rightMode="profile"
            onLeft={onOpenCalendar}
            onRight={onOpenSettings}
            centerContent={
              <h1
                aria-label={`Hey, ${displayName}`}
                className="flex flex-wrap items-baseline justify-center gap-x-1.5 pt-1"
                style={{ fontSize: 'var(--text-lg)', lineHeight: 1.15 }}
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
                      ['--word-delay' as string]: '80ms',
                      color: 'var(--ink)',
                    }}
                  >
                    {displayName}
                  </span>
                </span>
              </h1>
            }
          />
        </div>

        <div style={staggerStyle(40)} className="stagger-item flex flex-col gap-2">
          <p
            className="text-center font-medium tracking-[0.01em]"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
          >
            {monthLabel}
          </p>
          <DateStrip
            days={weekDays}
            entryDates={entryDates}
            selectedDate={todayKey}
            onSelectDate={onSelectDate}
          />
        </div>

        {/* Quiet centered bottom grab handle (swipe up or tap to hide shade & write) */}
        <button
          type="button"
          onClick={onStartWriting}
          onPointerDown={handleShadeGrabStart}
          aria-label="Slide up to open today's page"
          className="mx-auto flex h-6 min-h-[24px] w-24 items-center justify-center rounded-full border-0 bg-transparent p-0 touch-none"
        >
          <span
            aria-hidden="true"
            className="block h-[4px] w-10 rounded-full"
            style={{ backgroundColor: 'color-mix(in srgb, var(--ink) 18%, transparent)' }}
          />
        </button>
      </header>

      {/* Open stone canvas beneath the top shade holding the calm Notepad card */}
      <section
        aria-label="Today's journal page"
        data-away={away}
        className="home-canvas no-scrollbar overscroll-contain flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden px-4 pt-5 pb-[110px] sm:px-6 md:px-8 md:pb-[116px]"
      >
        {showReminderNudge && (
          <p
            className="font-serif-italic text-center"
            style={{ color: 'var(--sage)', fontSize: 'var(--text-sm)' }}
          >
            Whenever you&apos;re ready, today&apos;s page is open.
          </p>
        )}

        <button
          type="button"
          onClick={onStartWriting}
          aria-label={
            hasTodayContent
              ? `Edit note for ${formatDisplayDate(todayKey)}`
              : `Write note for ${formatDisplayDate(todayKey)}`
          }
          style={staggerStyle(80)}
          className="paper-note-btn stagger-item group flex w-full min-w-0 flex-col gap-3 rounded-[26px] p-5 text-left sm:p-6"
        >
          <div
            className="flex w-full min-w-0 items-center justify-between gap-3 border-b pb-3"
            style={{ borderColor: 'var(--line)' }}
          >
            <span
              className="truncate font-medium"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
            >
              {formatDisplayDate(todayKey, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </span>
            <span
              className="flex-none whitespace-nowrap"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
            >
              {hasTodayContent ? 'Tap to edit' : 'Tap to write'}
            </span>
          </div>

          {todayTags.length > 0 && (
            <div className="flex w-full flex-wrap gap-1.5">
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
            <div className="glimpse-clip pointer-events-none relative flex max-h-[260px] w-full min-w-0 flex-col gap-3 overflow-hidden">
              {todaySketchPosition === 'top' ? (
                <>
                  {doodlePreview}
                  {textPreview}
                </>
              ) : (
                <>
                  {textPreview}
                  {doodlePreview}
                </>
              )}
            </div>
          ) : (
            <p
              className="font-serif-italic py-8"
              style={{
                fontSize: 'var(--text-base)',
                color: 'var(--muted)',
                lineHeight: 1.75,
              }}
            >
              {dailyWhisper}
            </p>
          )}
        </button>

        {echo && <EchoCard echo={echo} onOpen={onSelectDate} />}

        {installPrompt}
      </section>
    </main>
  );
}
