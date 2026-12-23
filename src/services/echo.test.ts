import { describe, expect, it } from 'vitest';
import type { JournalEntry } from './db';
import { findEchoEntry } from './echo';

function makeEntry(date: string, content: string, sealedUntil?: string): JournalEntry {
  return {
    id: date,
    date,
    content,
    sealedUntil,
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('echo service', () => {
  it('returns null when only today or sealed entries exist', () => {
    const entries = [
      makeEntry('2026-12-24', 'Today'),
      makeEntry('2026-11-24', 'Secret capsule', '2027-01-01'),
    ];
    expect(findEchoEntry(entries, '2026-12-24')).toBeNull();
  });

  it('prefers 1 year ago over 1 month ago and 1 week ago', () => {
    const entries = [
      makeEntry('2025-12-24', 'Last winter'),
      makeEntry('2026-11-24', 'Last month'),
      makeEntry('2026-12-17', 'Last week'),
    ];
    const echo = findEchoEntry(entries, '2026-12-24');
    expect(echo?.label).toBe('A year ago');
    expect(echo?.entry.date).toBe('2025-12-24');
  });

  it('picks 1 month ago when no yearly entry exists', () => {
    const entries = [
      makeEntry('2026-11-24', 'Last month page'),
      makeEntry('2026-12-17', 'Last week page'),
    ];
    const echo = findEchoEntry(entries, '2026-12-24');
    expect(echo?.label).toBe('A month ago');
    expect(echo?.entry.date).toBe('2026-11-24');
  });

  it('falls back to a gentle earlier page when user has 2+ past entries', () => {
    const entries = [
      makeEntry('2026-12-22', 'Two days ago'),
      makeEntry('2026-12-23', 'Yesterday entry'),
    ];
    const echo = findEchoEntry(entries, '2026-12-24');
    expect(echo).not.toBeNull();
    expect(['Yesterday', '2 days ago']).toContain(echo?.label);
  });
});
