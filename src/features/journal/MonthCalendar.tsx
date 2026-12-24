import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getTodayKey, toDateKey } from '../../services/date';

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

interface MonthCalendarProps {
  year: number;
  monthIndex: number; // 0-11
  entryDates: ReadonlySet<string>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectDate: (dateKey: string) => void;
}

export function MonthCalendar({
  year,
  monthIndex,
  entryDates,
  onPrevMonth,
  onNextMonth,
  onSelectDate,
}: MonthCalendarProps) {
  const todayKey = getTodayKey();
  const monthDate = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const monthLabel = monthDate.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
  const firstDayOffset = monthDate.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells: Array<{ key: string; day: number; hasEntry: boolean; isFuture: boolean; isToday: boolean } | null> = [];
  for (let i = 0; i < firstDayOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = toDateKey(new Date(year, monthIndex, day, 12, 0, 0, 0));
    cells.push({
      key,
      day,
      hasEntry: entryDates.has(key),
      isFuture: key > todayKey,
      isToday: key === todayKey,
    });
  }

  return (
    <section
      aria-label={`Calendar for ${monthLabel}`}
      className="paper-card rounded-[24px] p-4 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={onPrevMonth}
          aria-label="Previous month"
          className="glass-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full"
        >
          <ChevronLeft size={18} strokeWidth={1.85} aria-hidden="true" />
        </button>

        <h2
          className="font-semibold tracking-[-0.015em]"
          style={{ fontSize: 'var(--text-base)', color: 'var(--ink)' }}
        >
          {monthLabel}
        </h2>

        <button
          type="button"
          onClick={onNextMonth}
          aria-label="Next month"
          className="glass-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full"
        >
          <ChevronRight size={18} strokeWidth={1.85} aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center sm:gap-2">
        {WEEKDAY_INITIALS.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            aria-hidden="true"
            className="flex h-8 items-center justify-center"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
          >
            {label}
          </span>
        ))}

        {cells.map((cell, index) => {
          if (!cell) {
            return <span key={`empty-${index}`} aria-hidden="true" />;
          }

          return (
            <button
              key={cell.key}
              type="button"
              disabled={cell.isFuture}
              aria-label={`${cell.day} ${monthLabel}${cell.hasEntry ? ', has entry' : ''}${cell.isToday ? ', today' : ''}`}
              aria-current={cell.isToday ? 'date' : undefined}
              onClick={() => onSelectDate(cell.key)}
              className={`${!cell.hasEntry && !cell.isFuture ? 'ghost-btn' : ''} mx-auto flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 font-normal tabular-nums sm:h-10 sm:min-h-[40px] sm:w-10 sm:min-w-[40px]`}
              style={{
                backgroundColor: cell.hasEntry ? 'var(--ink)' : 'transparent',
                color: cell.hasEntry ? 'var(--card)' : 'var(--ink)',
                boxShadow:
                  !cell.hasEntry && cell.isToday
                    ? 'inset 0 0 0 1.5px var(--sage)'
                    : 'none',
                opacity: cell.isFuture ? 0.3 : 1,
                fontSize: 'var(--text-sm)',
                fontWeight: cell.hasEntry || cell.isToday ? 600 : 400,
              }}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </section>
  );
}
