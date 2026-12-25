import { getPromptById } from '../data/prompts';
import { formatDisplayDate, getTodayKey } from './date';
import type { JournalEntry, Settings } from './db';
import { isEntrySealed } from './entries';

export interface MarkdownExportOptions {
  excludeSealed?: boolean;
  todayKey?: string;
}

export function formatEntriesAsMarkdown(
  entries: readonly JournalEntry[],
  options: MarkdownExportOptions = {},
): string {
  const todayKey = options.todayKey ?? getTodayKey();
  const visible = options.excludeSealed
    ? entries.filter((e) => !isEntrySealed(e, todayKey))
    : entries;

  if (visible.length === 0) {
    return '# MIRR Journal\n\n_No entries yet._\n';
  }

  const sorted = [...visible].sort((a, b) => a.date.localeCompare(b.date));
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

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface ParsedBackupResult {
  preferredName?: string;
  entries: JournalEntry[];
}

/**
 * Strictly validates a MIRR JSON backup file before restoring into IndexedDB.
 * Throws a human-readable Error on malformed or unsupported files.
 */
export function parseJsonBackup(rawText: string): ParsedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('This file is not valid JSON.');
  }

  if (!isRecord(parsed)) {
    throw new Error('Invalid backup format.');
  }

  if (parsed.app !== 'MIRR' || !Array.isArray(parsed.entries)) {
    throw new Error('Choose a JSON backup exported from MIRR.');
  }

  const now = Date.now();
  const seenDates = new Set<string>();
  const entries: JournalEntry[] = [];

  for (const item of parsed.entries) {
    if (!isRecord(item)) continue;
    const date = typeof item.date === 'string' ? item.date : '';
    if (!DATE_KEY_PATTERN.test(date) || seenDates.has(date)) continue;

    const content = typeof item.content === 'string' ? item.content : '';
    const id =
      typeof item.id === 'string' && item.id.trim().length > 0
        ? item.id
        : `restored-${date}`;
    const createdAt =
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
        ? item.createdAt
        : now;
    const updatedAt =
      typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
        ? item.updatedAt
        : createdAt;

    const tags = Array.isArray(item.tags)
      ? item.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : undefined;

    const entry: JournalEntry = {
      id,
      date,
      content,
      promptId: typeof item.promptId === 'string' ? item.promptId : undefined,
      tags: tags && tags.length > 0 ? tags : undefined,
      sealedUntil:
        typeof item.sealedUntil === 'string' && DATE_KEY_PATTERN.test(item.sealedUntil)
          ? item.sealedUntil
          : undefined,
      sketchDataUrl:
        typeof item.sketchDataUrl === 'string' && item.sketchDataUrl.startsWith('data:image/')
          ? item.sketchDataUrl
          : undefined,
      sketchPosition: item.sketchPosition === 'bottom' ? 'bottom' : 'top',
      annotationDataUrl:
        typeof item.annotationDataUrl === 'string' &&
        item.annotationDataUrl.startsWith('data:image/')
          ? item.annotationDataUrl
          : undefined,
      blockAnnotations: Array.isArray(item.blockAnnotations)
        ? (item.blockAnnotations as JournalEntry['blockAnnotations'])
        : undefined,
      createdAt,
      updatedAt,
    };

    const hasAnything =
      entry.content.trim().length > 0 ||
      Boolean(entry.sketchDataUrl) ||
      Boolean(entry.annotationDataUrl) ||
      Boolean(entry.blockAnnotations && entry.blockAnnotations.length > 0);
    if (!hasAnything) continue;

    seenDates.add(date);
    entries.push(entry);
  }

  return {
    preferredName:
      typeof parsed.preferredName === 'string' ? parsed.preferredName.trim() : undefined,
    entries,
  };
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
