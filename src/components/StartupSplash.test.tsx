import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeSkeleton } from './HomeSkeleton';
import { StartupSplash } from './StartupSplash';

describe('StartupSplash & HomeSkeleton', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('auto-completes startup splash after hold + exit animation', () => {
    const onDone = vi.fn();
    render(<StartupSplash onDone={onDone} />);

    expect(screen.getByRole('status', { name: 'Opening MIRR' })).toBeInTheDocument();
    expect(screen.getByText('A quiet page, every day.')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1750);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('lets users tap to skip the splash immediately', () => {
    const onDone = vi.fn();
    render(<StartupSplash onDone={onDone} />);

    fireEvent.click(screen.getByRole('status', { name: 'Opening MIRR' }));
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('renders layout-matched HomeSkeleton cleanly', () => {
    render(<HomeSkeleton />);
    const main = screen.getByRole('main', { name: 'Loading MIRR' });
    expect(main).toHaveAttribute('aria-busy', 'true');
  });
});
