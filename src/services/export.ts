import { getPromptById } from '../data/prompts';
import { formatDisplayDate, getTodayKey } from './date';
import type { JournalEntry, Settings } from './db';

export function formatEntriesAsMarkdown(entries: readonly JournalEntry[]): string {
  if (entries.length === 0) {
    return '# MIRR Journal\n\n_No entries yet._\n';
  }

  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const sections = sorted.map((entry) => {
    const heading = `## ${formatDisplayDate(entry.date)} (${entry.date})`;
    const prompt = getPromptById(entry.promptId);
    const promptLine = prompt ? `\n*${prompt.text}*\n` : '';
    return `${heading}${promptLine}\n${entry.content.trim()}`;
  });

  return `# MIRR Journal\n\n${sections.join('\n\n---\n\n')}\n`;
}

export interface JsonExportPayload {
  app: 'MIRR';
  version: 1;
  exportedAt: string;
  preferredName: string;
  entries: JournalEntry[];
}

export function formatEntriesAsJson(
  entries: readonly JournalEntry[],
  settings?: Pick<Settings, 'preferredName'>,
): string {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const payload: JsonExportPayload = {
    app: 'MIRR',
    version: 1,
    exportedAt: new Date().toISOString(),
    preferredName: settings?.preferredName ?? '',
    entries: sorted,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Generates an RFC 5545 .ics calendar file for a daily gentle reminder.
 * Using the device's OS calendar provides real background alerts with no backend.
 */
export function formatReminderIcs(reminderTime: string): string {
  const [hourStr = '20', minuteStr = '00'] = reminderTime.split(':');
  const hour = String(Number(hourStr) || 0).padStart(2, '0');
  const minute = String(Number(minuteStr) || 0).padStart(2, '0');
  const todayCompact = getTodayKey().replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MIRR//Journal Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:mirr-daily-reminder-${todayCompact}@mirr.local`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${todayCompact}T${hour}${minute}00`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:Time for your MIRR page',
    'DESCRIPTION:A quiet moment to write whatever is on your mind.',
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Time for your MIRR page',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
