import { CalendarDays } from 'lucide-react';
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DateStrip } from '../../components/DateStrip';
import { MemoriesCard } from '../../components/MemoriesCard';
import { MirrBrandMark } from '../../components/MirrBrandMark';
import { QuickMenu } from '../../components/QuickMenu';
import { TopBar } from '../../components/TopBar';
import { getDailyWhisper } from '../../data/whispers';
import { formatDisplayDate, fromDateKey, getCurrentWeek, getTodayKey } from '../../services/date';
import type {
  BlockAnnotationRecord,
  JournalEntry,
  ThemePreference,
} from '../../services/db';
import type { EchoItem } from '../../services/echo';
import { RichPreview } from '../editor/RichPreview';

interface HomeViewProps {
  preferredName?: string;
  todayKey?: string;
  theme: ThemePreference;
  isInstalled?: boolean;
  todayContent?: string;
  todayTags: readonly string[];
  todaySketchDataUrl?: string;
  todaySketchPosition?: 'top' | 'bottom';
  todayAnnotationDataUrl?: string;
  todayBlockAnnotations?: readonly BlockAnnotationRecord[];
  echo?: EchoItem | null;
  recentEntries?: readonly JournalEntry[];
  entryDates?: ReadonlySet<string>;
  away?: boolean;
  showReminderNudge?: boolean;
  installPrompt?: ReactNode;
  onOpenCalendar: () => void;
  onOpenSettings: () => void;
  onChangeTheme: (theme: ThemePreference) => void;
  onInstallApp?: () => void;
  onUpdateApp?: () => void;
  onSelectDate: (dateKey: string) => void;
  onStartWriting: () => void;
  onStartDrawing: () => void;
}

const EMPTY_DATES: ReadonlySet<string> = new Set();

function staggerStyle(delayMs: number): CSSProperties {
  return { '--stagger-delay': `${delayMs}ms` } as CSSProperties;
}

export function HomeView({
  preferredName,
  todayKey: todayKeyProp,
  theme,
  isInstalled = false,
  todayContent = '',
  todayTags,
  todaySketchDataUrl,
  todaySketchPosition = 'top',
  todayAnnotationDataUrl,
  todayBlockAnnotations,
  echo = null,
  recentEntries = [],
  entryDates = EMPTY_DATES,
  away = false,
  showReminderNudge = false,
  installPrompt,
  onOpenCalendar,
  onOpenSettings,
  onChangeTheme,
  onInstallApp,
  onUpdateApp,
  onSelectDate,
  onStartWriting,
  onStartDrawing,
}: HomeViewProps) {
  const displayName = preferredName?.trim() || 'you';
  const todayKey = todayKeyProp ?? getTodayKey();
  const weekDays = getCurrentWeek(fromDateKey(todayKey));
  const monthLabel = formatDisplayDate(todayKey, { month: 'long', year: 'numeric' });
  const dailyWhisper = getDailyWhisper(todayKey);
  const hasTodayText = todayContent.trim().length > 0;
  const hasTodayContent =
    hasTodayText || Boolean(todaySketchDataUrl) || Boolean(todayAnnotationDataUrl);

  // Subtle Control-Center pull-up gesture on the top shade's grab bar
  const [shadeDragY, setShadeDragY] = useState<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);

  const handleShadeGrabStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    dragStartYRef.current = event.clientY;
    setShadeDragY(0);

    const handleMove = (moveEvent: PointerEvent) => {
      if (dragStartYRef.current === null) return;
      const delta = moveEvent.clientY - dragStartYRef.current;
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
      className="dot-grid-paper flex w-full flex-none items-center justify-center overflow-hidden rounded-[14px] border p-2"
      style={{ borderColor: 'var(--line)' }}
    >
      <img
        src={todaySketchDataUrl}
        alt="Saved doodle preview"
        className="sketch-ink-layer max-h-[160px] w-auto max-w-full object-contain"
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
      {/* Top curved Control-Center shade with generous editorial breathing room:
          Row 1: [ MIRR Logo ]                      [ Calendar ] [ Menu ]
          Row 2:             Hey, {name} · December 2026
          Row 3:              S  M  T  W  [T]  F  S
          Handle:                    ────                                   */}
      <header
        aria-label="Journal overview shade"
        data-away={away}
        data-dragging={shadeDragY !== null}
        style={
          shadeDragY !== null
            ? { transform: `translate3d(0, ${shadeDragY}px, 0)` }
            : undefined
        }
        className="top-shade relative z-20 flex flex-none flex-col gap-4 rounded-b-[32px] px-5 pt-4 pb-2.5 sm:px-7 md:mx-4 md:px-8 md:pt-5"
      >
        <div style={staggerStyle(0)} className="stagger-item relative z-30">
          <TopBar
            leftSlot={
              <button
                type="button"
                onClick={() => onSelectDate(todayKey)}
                aria-label="Mirr journal — open today's page"
                className="flex min-h-[46px] min-w-0 items-center rounded-[14px] border-0 bg-transparent px-0.5 py-0"
              >
                <MirrBrandMark logoSize={46} />
              </button>
            }
            rightSlot={
              <>
                <button
                  type="button"
                  onClick={onOpenCalendar}
                  aria-label="Calendar"
                  className="header-pill-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full"
                  style={{ color: 'var(--sage)' }}
                >
                  <CalendarDays size={18} strokeWidth={1.85} aria-hidden="true" />
                </button>
                <QuickMenu
                  theme={theme}
                  isInstalled={isInstalled}
                  onWriteToday={onStartWriting}
                  onDrawToday={onStartDrawing}
                  onOpenCalendar={onOpenCalendar}
                  onOpenSettings={onOpenSettings}
                  onChangeTheme={onChangeTheme}
                  onInstallApp={onInstallApp}
                  onUpdateApp={onUpdateApp}
                />
              </>
            }
          />
        </div>

        <div
          style={staggerStyle(35)}
          className="stagger-item flex flex-col items-center gap-1 text-center"
        >
          <h1
            aria-label={`Hey, ${displayName}`}
            className="flex flex-wrap items-baseline justify-center gap-x-1.5"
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
          <p
            className="font-medium tracking-[0.015em]"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', lineHeight: 1.3 }}
          >
            {monthLabel}
          </p>
        </div>

        <div style={staggerStyle(65)} className="stagger-item">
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
          className="mx-auto -mt-1 flex h-6 min-h-[24px] w-24 items-center justify-center rounded-full border-0 bg-transparent p-0 touch-none"
        >
          <span
            aria-hidden="true"
            className="block h-[4px] w-10 rounded-full"
            style={{ backgroundColor: 'color-mix(in srgb, var(--ink) 16%, transparent)' }}
          />
        </button>
      </header>

      {/* Open stone canvas beneath the top shade holding Today's Notepad & unified Memories */}
      <section
        aria-label="Today's journal page"
        data-away={away}
        className="home-canvas no-scrollbar overscroll-contain relative z-0 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden px-4 pt-5 pb-[116px] sm:px-6 md:px-8 md:pb-[124px]"
      >
        {showReminderNudge && (
          <p
            className="font-serif-italic flex-none text-center"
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
          style={staggerStyle(95)}
          className="paper-note-btn stagger-item group flex w-full min-w-0 flex-none flex-col gap-3 rounded-[24px] p-5 text-left sm:p-6"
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
            <div className="pointer-events-none relative flex w-full min-w-0 flex-col gap-3">
              {todaySketchPosition === 'top' ? (
                <>
                  {doodlePreview}
                  {textPreview && (
                    <div className="glimpse-clip max-h-[160px] w-full min-w-0 overflow-hidden">
                      {textPreview}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {textPreview && (
                    <div className="glimpse-clip max-h-[160px] w-full min-w-0 overflow-hidden">
                      {textPreview}
                    </div>
                  )}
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

        <MemoriesCard
          echo={echo}
          recentEntries={recentEntries}
          onOpen={onSelectDate}
          onSeeAll={onOpenCalendar}
        />

        {installPrompt && <div className="flex-none">{installPrompt}</div>}
      </section>
    </main>
  );
}
