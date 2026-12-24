import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { JournalEntry } from '../services/db';
import { MemoriesCard } from './MemoriesCard';

const echoEntry: JournalEntry = {
  id: 'e0',
  date: '2026-12-22',
  content: 'A quiet morning before the trip.',
  createdAt: 1,
  updatedAt: 1,
};

const recentEntry: JournalEntry = {
  id: 'e1',
  date: '2026-12-23',
  content: '**What** a calm day with coffee.',
  tags: ['Life'],
  createdAt: 2,
  updatedAt: 2,
};

const sketchEntry: JournalEntry = {
  id: 'e2',
  date: '2026-12-21',
  content: '',
  sketchDataUrl: 'data:image/png;base64,abc',
  createdAt: 3,
  updatedAt: 3,
};

describe('MemoriesCard', () => {
  it('renders nothing when there is no echo or recent entry', () => {
    const { container } = render(
      <MemoriesCard echo={null} recentEntries={[]} onOpen={vi.fn()} onSeeAll={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('groups echo and recent entries cleanly with single-line excerpts and sketch thumbnail', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onSeeAll = vi.fn();

    const { container } = render(
      <MemoriesCard
        echo={{ entry: echoEntry, label: '2 days ago' }}
        recentEntries={[recentEntry, sketchEntry]}
        onOpen={onOpen}
        onSeeAll={onSeeAll}
      />,
    );

    expect(screen.getByText('2 days ago · 22 Dec')).toBeInTheDocument();
    expect(screen.getByText('A quiet morning before the trip.')).toBeInTheDocument();
    expect(screen.getByText('What a calm day with coffee.')).toBeInTheDocument();
    expect(screen.getByText('Sketch page')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      'data:image/png;base64,abc',
    );

    await user.click(screen.getByRole('button', { name: /2 days ago/i }));
    expect(onOpen).toHaveBeenCalledWith('2026-12-22');

    await user.click(screen.getByRole('button', { name: 'See all' }));
    expect(onSeeAll).toHaveBeenCalledTimes(1);
  });
});
