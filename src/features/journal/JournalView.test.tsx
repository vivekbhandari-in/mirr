import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { JournalEntry } from '../../services/db';
import { JournalView } from './JournalView';

const ENTRIES: JournalEntry[] = [
  {
    id: '1',
    date: '2026-12-10',
    content: 'Rainy afternoon reading by the window.',
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: '2',
    date: '2026-12-12',
    content: 'Long walk with good music.',
    createdAt: 2,
    updatedAt: 2,
  },
];

describe('JournalView', () => {
  it('shows empty state with Write today action when no entries exist', () => {
    render(
      <JournalView
        entries={[]}
        entryDates={new Set()}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        onSelectDate={vi.fn()}
        onWriteToday={vi.fn()}
        onDeleteEntry={vi.fn(async () => undefined)}
      />,
    );

    expect(screen.getByText('Your first page is waiting.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Write today's page" })).toBeInTheDocument();
  });

  it('filters entries by search query and shows empty search message', async () => {
    const user = userEvent.setup();
    render(
      <JournalView
        entries={ENTRIES}
        entryDates={new Set(ENTRIES.map((e) => e.date))}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        onSelectDate={vi.fn()}
        onWriteToday={vi.fn()}
        onDeleteEntry={vi.fn(async () => undefined)}
      />,
    );

    const search = screen.getByRole('searchbox', { name: 'Search your pages' });
    await user.type(search, 'music');
    expect(screen.getByText('Long walk with good music.')).toBeInTheDocument();
    expect(screen.queryByText('Rainy afternoon reading by the window.')).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'nonexistent');
    expect(
      screen.getByText('No page has those words. Try another.'),
    ).toBeInTheDocument();

    // Empty-state Clear search button restores entries cleanly
    const clearButtons = screen.getAllByRole('button', { name: 'Clear search' });
    await user.click(clearButtons[clearButtons.length - 1]!);
    expect(screen.getByText('Long walk with good music.')).toBeInTheDocument();
  });

  it('requires confirmation before deleting an entry', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn(async () => undefined);
    render(
      <JournalView
        entries={[ENTRIES[0]!]}
        entryDates={new Set(['2026-12-10'])}
        onBack={vi.fn()}
        onOpenSettings={vi.fn()}
        onSelectDate={vi.fn()}
        onWriteToday={vi.fn()}
        onDeleteEntry={onDelete}
      />,
    );

    await user.click(screen.getByRole('button', { name: /delete entry for/i }));
    expect(screen.getByText("Delete this page? This can't be undone.")).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDelete).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /delete entry for/i }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith('2026-12-10');
  });
});
