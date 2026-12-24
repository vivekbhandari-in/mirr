import type { WeekDayItem } from '../services/date';

interface DateStripProps {
  days: WeekDayItem[];
  entryDates: ReadonlySet<string>;
  selectedDate?: string;
  onSelectDate: (dateKey: string) => void;
}

export function DateStrip({
  days,
  entryDates,
  selectedDate,
  onSelectDate,
}: DateStripProps) {
  return (
    <div
      role="group"
      aria-label="This week"
      className="grid grid-cols-7 gap-1 text-center sm:gap-2"
    >
      {days.map((day) => {
        const hasEntry = entryDates.has(day.key);
        const isHighlighted = selectedDate ? selectedDate === day.key : day.isToday;
        const singleLetter = day.weekdayShort.slice(0, 1).toUpperCase();

        return (
          <button
            key={day.key}
            type="button"
            disabled={day.isFuture}
            aria-label={`${day.weekdayShort} ${day.dayNumber}${day.isToday ? ', today' : ''}${hasEntry ? ', has entry' : ''}`}
            aria-current={day.isToday ? 'date' : undefined}
            onClick={() => onSelectDate(day.key)}
            className={`${!isHighlighted && !day.isFuture ? 'ghost-btn' : ''} mx-auto flex min-h-[62px] w-full max-w-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] px-0 py-2`}
            style={{
              backgroundColor: isHighlighted ? 'var(--glass-bg)' : 'transparent',
              border: isHighlighted
                ? '1px solid var(--glass-border)'
                : '1px solid transparent',
              boxShadow: isHighlighted
                ? 'var(--glass-rim), var(--shadow-soft)'
                : 'none',
              backdropFilter: isHighlighted ? 'blur(12px)' : undefined,
              WebkitBackdropFilter: isHighlighted ? 'blur(12px)' : undefined,
              opacity: day.isFuture ? 0.36 : 1,
              lineHeight: 1.2,
            }}
          >
            <span
              className="font-medium"
              style={{
                fontSize: 'var(--text-sm)',
                color: isHighlighted ? 'var(--muted)' : 'var(--muted)',
              }}
            >
              {singleLetter}
            </span>
            <span
              className={isHighlighted ? 'font-semibold tabular-nums' : 'font-medium tabular-nums'}
              style={{
                fontSize: 'var(--text-base)',
                color: isHighlighted ? 'var(--ink)' : 'var(--muted)',
              }}
            >
              {day.dayNumber}
            </span>
            <span
              aria-hidden="true"
              className="block h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: hasEntry ? 'var(--sage)' : 'transparent',
              }}
            />
          </button>
        );
      })}
    </div>
  );
}
