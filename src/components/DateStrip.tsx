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

        return (
          <button
            key={day.key}
            type="button"
            disabled={day.isFuture}
            aria-label={`${day.weekdayShort} ${day.dayNumber}${day.isToday ? ', today' : ''}${hasEntry ? ', has entry' : ''}`}
            aria-current={day.isToday ? 'date' : undefined}
            onClick={() => onSelectDate(day.key)}
            className={`${!isHighlighted && !day.isFuture ? 'ghost-btn' : ''} flex min-w-0 flex-col items-center justify-center gap-1 rounded-[16px] px-0 py-2`}
            style={{
              backgroundColor: isHighlighted ? 'var(--card)' : 'transparent',
              border: isHighlighted ? '1px solid var(--line)' : '1px solid transparent',
              boxShadow: isHighlighted ? 'var(--shadow-soft)' : 'none',
              opacity: day.isFuture ? 0.34 : 1,
              lineHeight: 1.25,
            }}
          >
            <span
              style={{
                fontSize: 'var(--text-sm)',
                color: 'var(--muted)',
              }}
            >
              {day.weekdayShort}
            </span>
            <span
              className={day.isToday ? 'font-semibold tabular-nums' : 'font-normal tabular-nums'}
              style={{
                fontSize: 'var(--text-base)',
                color: 'var(--ink)',
              }}
            >
              {day.dayNumber}
            </span>
            <span
              aria-hidden="true"
              className="mt-0.5 block h-1.5 w-1.5 rounded-full"
              style={{
                border: hasEntry ? '1px solid var(--ink)' : '1px solid var(--muted)',
                backgroundColor: hasEntry ? 'var(--ink)' : 'transparent',
              }}
            />
          </button>
        );
      })}
    </div>
  );
}
