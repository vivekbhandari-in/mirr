import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JournalEntry } from '../../services/db';
import type { SaveEntryInput } from '../../services/entries';
import { AUTOSAVE_DEBOUNCE_MS, useAutosave } from './useAutosave';

describe('useAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces saves and shows Saved only after the write resolves', async () => {
    let resolveSave: ((entry: JournalEntry | null) => void) | undefined;
    const saveFn = vi.fn(
      (input: SaveEntryInput) =>
        new Promise<JournalEntry | null>((resolve) => {
          resolveSave = resolve;
          void input;
        }),
    );

    const { result } = renderHook(() =>
      useAutosave({
        date: '2026-12-24',
        active: true,
        initialContent: '',
        saveFn,
      }),
    );

    act(() => {
      result.current.setContent('Writing slowly');
    });

    expect(result.current.statusText).toBe('Saving…');
    expect(saveFn).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS);
    });

    expect(saveFn).toHaveBeenCalledTimes(1);
    expect(saveFn).toHaveBeenCalledWith({
      date: '2026-12-24',
      content: 'Writing slowly',
      promptId: undefined,
    });
    // Still Saving… until promise resolves
    expect(result.current.statusText).toBe('Saving…');

    await act(async () => {
      resolveSave?.({
        id: '1',
        date: '2026-12-24',
        content: 'Writing slowly',
        createdAt: 1,
        updatedAt: 2,
      });
    });

    expect(result.current.statusText).toBe('Saved');
  });

  it('flushes latest text immediately on navigation/flush before debounce expires', async () => {
    const saveFn = vi.fn(async (input: SaveEntryInput): Promise<JournalEntry | null> => ({
      id: '1',
      date: input.date,
      content: input.content,
      createdAt: 1,
      updatedAt: 2,
    }));

    const { result } = renderHook(() =>
      useAutosave({
        date: '2026-12-24',
        active: true,
        initialContent: '',
        saveFn,
      }),
    );

    act(() => {
      result.current.setContent('First');
      result.current.setContent('Final text before back');
    });

    let flushOutcome: { ok: boolean; hadContent: boolean } | undefined;
    await act(async () => {
      flushOutcome = await result.current.flush();
    });

    expect(flushOutcome).toEqual({ ok: true, hadContent: true });
    expect(saveFn).toHaveBeenCalledTimes(1);
    expect(saveFn).toHaveBeenCalledWith({
      date: '2026-12-24',
      content: 'Final text before back',
      promptId: undefined,
    });
    expect(result.current.statusText).toBe('Saved');
  });

  it('flushes pending edits on visibilitychange hidden', async () => {
    const saveFn = vi.fn(async (input: SaveEntryInput): Promise<JournalEntry | null> => ({
      id: '1',
      date: input.date,
      content: input.content,
      createdAt: 1,
      updatedAt: 2,
    }));

    const { result } = renderHook(() =>
      useAutosave({
        date: '2026-12-24',
        active: true,
        initialContent: '',
        saveFn,
      }),
    );

    act(() => {
      result.current.setContent('Saved before switching app');
    });

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(saveFn).toHaveBeenCalledWith({
      date: '2026-12-24',
      content: 'Saved before switching app',
      promptId: undefined,
    });

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  it('keeps draft text on screen and reports error when save fails', async () => {
    const saveFn = vi.fn(async () => {
      throw new Error('QuotaExceededError');
    });

    const { result } = renderHook(() =>
      useAutosave({
        date: '2026-12-24',
        active: true,
        initialContent: '',
        saveFn,
      }),
    );

    act(() => {
      result.current.setContent('Important words');
    });

    let outcome: { ok: boolean; hadContent: boolean } | undefined;
    await act(async () => {
      outcome = await result.current.flush();
    });

    expect(outcome).toEqual({ ok: false, hadContent: true });
    expect(result.current.content).toBe('Important words');
    expect(result.current.status).toBe('error');
    expect(result.current.statusText).toMatch(/couldn't save/i);
  });

  it('skips content React state churn when syncContentState is false while still flushing latest text', async () => {
    const saveFn = vi.fn(async (input: SaveEntryInput): Promise<JournalEntry | null> => ({
      id: '1',
      date: input.date,
      content: input.content,
      createdAt: 1,
      updatedAt: 2,
    }));

    const { result } = renderHook(() =>
      useAutosave({
        date: '2026-12-24',
        active: true,
        initialContent: '',
        syncContentState: false,
        saveFn,
      }),
    );

    act(() => {
      result.current.setContent('Typing without rerender storm');
    });

    expect(result.current.hasContent).toBe(true);
    expect(result.current.content).toBe('');

    await act(async () => {
      await result.current.flush();
    });

    expect(saveFn).toHaveBeenCalledWith({
      date: '2026-12-24',
      content: 'Typing without rerender storm',
      promptId: undefined,
    });
    expect(result.current.statusText).toBe('Saved');
  });
});
