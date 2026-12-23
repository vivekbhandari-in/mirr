/**
 * Local-time date utilities.
 * Always uses local calendar fields (never UTC toISOString) so entries
 * never shift across midnight in non-UTC timezones.
 */

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function fromDateKey(key: string): Date {
  const [yearStr, monthStr, dayStr] = key.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function getGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'good morning';
  if (hour < 17) return 'good afternoon';
  return 'good evening';
}

export interface WeekDayItem {
  key: string;
  weekdayShort: string;
  dayNumber: number;
  isToday: boolean;
  isFuture: boolean;
}

export function getCurrentWeek(now: Date = new Date()): WeekDayItem[] {
  const todayKey = toDateKey(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  start.setDate(start.getDate() - start.getDay());

  const days: WeekDayItem[] = [];
  for (let i = 0; i < 7; i += 1) {
    const current = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12, 0, 0, 0);
    const key = toDateKey(current);
    days.push({
      key,
      weekdayShort: current.toLocaleDateString('en-GB', { weekday: 'short' }),
      dayNumber: current.getDate(),
      isToday: key === todayKey,
      isFuture: key > todayKey,
    });
  }
  return days;
}

export function formatDisplayDate(
  key: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  },
): string {
  return fromDateKey(key).toLocaleDateString('en-GB', options);
}

export function addDaysToKey(key: string, days: number): string {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}
