import { describe, expect, it } from 'vitest';
import type { JournalEntry } from './db';
import {
  formatEntriesAsJson,
  formatEntriesAsMarkdown,
  formatReminderIcs,
} from './export';

const SAMPLE_ENTRIES: JournalEntry[] = [
  {
    id: 'a',
    date: '2026-12-20',
    content: 'Took a slow walk.',
    promptId: 'how-was-my-day',
    createdAt: 100,
    updatedAt: 200,
  },
  {
    id: 'b',
    date: '2026-12-24',
    content: 'Quiet evening at home.',
    createdAt: 300,
    updatedAt: 400,
  },
];

describe('export service', () => {
  it('formats empty journal as readable Markdown', () => {
    expect(formatEntriesAsMarkdown([])).toContain('No entries yet');
  });

  it('formats entries chronologically as Markdown including prompt text', () => {
    const md = formatEntriesAsMarkdown(SAMPLE_ENTRIES);
    expect(md).toContain('# MIRR Journal');
    expect(md).toContain('(2026-12-20)');
    expect(md).toContain('*How was my day?*');
    expect(md).toContain('Took a slow walk.');
    expect(md.indexOf('2026-12-20')).toBeLessThan(md.indexOf('2026-12-24'));
  });

  it('formats entries as valid JSON with metadata', () => {
    const raw = formatEntriesAsJson(SAMPLE_ENTRIES, { preferredName: 'Adnan' });
    const parsed = JSON.parse(raw) as {
      app: string;
      preferredName: string;
      entries: JournalEntry[];
    };
    expect(parsed.app).toBe('MIRR');
    expect(parsed.preferredName).toBe('Adnan');
    expect(parsed.entries).toHaveLength(2);
  });

  it('generates a valid daily repeating .ics calendar reminder', () => {
    const ics = formatReminderIcs('20:30');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('RRULE:FREQ=DAILY');
    expect(ics).toContain('T203000');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('END:VCALENDAR');
  });
});
