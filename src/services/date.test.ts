import { describe, expect, it } from 'vitest';
import {
  formatDisplayDate,
  fromDateKey,
  getCurrentWeek,
  getGreeting,
  toDateKey,
} from './date';

describe('date service', () => {
  it('formats local calendar dates without UTC shifting', () => {
    const lateNightLocal = new Date(2026, 11, 24, 23, 55, 0);
    const earlyMorningLocal = new Date(2026, 0, 1, 0, 5, 0);

    expect(toDateKey(lateNightLocal)).toBe('2026-12-24');
    expect(toDateKey(earlyMorningLocal)).toBe('2026-01-01');
  });

  it('round-trips a YYYY-MM-DD key at local noon', () => {
    const d = fromDateKey('2026-07-04');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(6);
    expect(d.getDate()).toBe(4);
    expect(d.getHours()).toBe(12);
  });

  it('returns time-appropriate lowercase greetings', () => {
    expect(getGreeting(new Date(2026, 0, 1, 8, 0))).toBe('good morning');
    expect(getGreeting(new Date(2026, 0, 1, 12, 0))).toBe('good afternoon');
    expect(getGreeting(new Date(2026, 0, 1, 16, 59))).toBe('good afternoon');
    expect(getGreeting(new Date(2026, 0, 1, 17, 0))).toBe('good evening');
    expect(getGreeting(new Date(2026, 0, 1, 22, 30))).toBe('good evening');
  });

  it('builds a 7-day Sunday-to-Saturday week and disables future days', () => {
    // Thursday, Dec 24, 2026
    const thursday = new Date(2026, 11, 24, 10, 0);
    const week = getCurrentWeek(thursday);

    expect(week).toHaveLength(7);
    expect(week[0]?.key).toBe('2026-12-20'); // Sunday
    expect(week[4]?.key).toBe('2026-12-24'); // Thursday (today)
    expect(week[4]?.isToday).toBe(true);
    expect(week[4]?.isFuture).toBe(false);
    expect(week[5]?.key).toBe('2026-12-25'); // Friday (future)
    expect(week[5]?.isFuture).toBe(true);
    expect(week[6]?.isFuture).toBe(true);
  });

  it('formats display dates readably', () => {
    expect(formatDisplayDate('2026-12-24')).toContain('24');
    expect(formatDisplayDate('2026-12-24')).toContain('December');
  });
});
