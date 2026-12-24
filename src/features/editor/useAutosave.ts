import { useCallback, useEffect, useRef, useState } from 'react';
import type { JournalEntry } from '../../services/db';
import type { SaveEntryInput } from '../../services/entries';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export const AUTOSAVE_DEBOUNCE_MS = 400;

interface UseAutosaveOptions {
  date: string | null;
  active: boolean;
  initialContent: string;
  initialPromptId?: string;
  syncContentState?: boolean;
  saveFn: (input: SaveEntryInput) => Promise<JournalEntry | null>;
  onSaved?: (entry: JournalEntry | null, date: string) => void;
}

export interface UseAutosaveResult {
  content: string;
  hasContent: boolean;
  promptId: string | undefined;
  status: SaveStatus;
  statusText: string;
  setContent: (value: string) => void;
  setPromptId: (nextPromptId: string | undefined) => void;
  flush: () => Promise<{ ok: boolean; hadContent: boolean }>;
  resetDraft: (content: string, promptId?: string) => void;
}

export function useAutosave({
  date,
  active,
  initialContent,
  initialPromptId,
  syncContentState = true,
  saveFn,
  onSaved,
}: UseAutosaveOptions): UseAutosaveResult {
  const [content, setContentState] = useState(initialContent);
  const [hasContent, setHasContent] = useState(() => initialContent.trim().length > 0);
  const [promptId, setPromptIdState] = useState<string | undefined>(initialPromptId);
  const [status, setStatus] = useState<SaveStatus>('idle');

  const timerRef = useRef<number | null>(null);
  const contentRef = useRef(initialContent);
  const promptIdRef = useRef<string | undefined>(initialPromptId);
  const dateRef = useRef<string | null>(date);
  const dirtyRef = useRef(false);
  const seqRef = useRef(0);
  const mountedRef = useRef(true);
  const saveFnRef = useRef(saveFn);
  const onSavedRef = useRef(onSaved);

  saveFnRef.current = saveFn;
  onSavedRef.current = onSaved;
  dateRef.current = date;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const persistNow = useCallback(async (): Promise<{ ok: boolean; hadContent: boolean }> => {
    clearTimer();
    const currentDate = dateRef.current;
    const currentContent = contentRef.current;
    const currentPromptId = promptIdRef.current;
    const hadContent = currentContent.trim().length > 0;

    if (!currentDate) {
      return { ok: true, hadContent: false };
    }

    if (!dirtyRef.current) {
      return { ok: true, hadContent };
    }

    const requestSeq = ++seqRef.current;
    if (mountedRef.current) {
      setStatus((prev) => (prev === 'saving' ? prev : 'saving'));
    }

    try {
      const saved = await saveFnRef.current({
        date: currentDate,
        content: currentContent,
        promptId: currentPromptId,
      });

      // Only update status/dirty if no newer edit happened while awaiting.
      if (requestSeq === seqRef.current) {
        dirtyRef.current = false;
        if (mountedRef.current) {
          const nextStatus: SaveStatus = hadContent ? 'saved' : 'idle';
          setStatus((prev) => (prev === nextStatus ? prev : nextStatus));
        }
      }
      onSavedRef.current?.(saved, currentDate);
      return { ok: true, hadContent };
    } catch {
      // Keep the draft text intact on screen and report failure honestly.
      if (mountedRef.current && requestSeq === seqRef.current) {
        setStatus('error');
      }
      return { ok: false, hadContent };
    }
  }, [clearTimer]);

  const scheduleSave = useCallback(() => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      void persistNow();
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [clearTimer, persistNow]);

  const setContent = useCallback(
    (value: string) => {
      contentRef.current = value;
      dirtyRef.current = true;
      seqRef.current += 1;
      const nonEmpty = value.trim().length > 0;
      setHasContent((prev) => (prev === nonEmpty ? prev : nonEmpty));
      if (syncContentState) {
        setContentState(value);
      }
      setStatus((prev) => (prev === 'saving' ? prev : 'saving'));
      scheduleSave();
    },
    [scheduleSave, syncContentState],
  );

  const setPromptId = useCallback(
    (nextPromptId: string | undefined) => {
      promptIdRef.current = nextPromptId;
      setPromptIdState(nextPromptId);
      if (contentRef.current.trim().length > 0) {
        dirtyRef.current = true;
        seqRef.current += 1;
        setStatus((prev) => (prev === 'saving' ? prev : 'saving'));
        scheduleSave();
      }
    },
    [scheduleSave],
  );

  const resetDraft = useCallback(
    (nextContent: string, nextPromptId?: string) => {
      clearTimer();
      seqRef.current += 1;
      dirtyRef.current = false;
      contentRef.current = nextContent;
      promptIdRef.current = nextPromptId;
      setContentState(nextContent);
      setHasContent(nextContent.trim().length > 0);
      setPromptIdState(nextPromptId);
      setStatus(nextContent.trim().length > 0 ? 'saved' : 'idle');
    },
    [clearTimer],
  );

  // Flush pending edits whenever the page is hidden or backgrounded.
  useEffect(() => {
    if (!active) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void persistNow();
      }
    };

    const handlePageHide = () => {
      void persistNow();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [active, persistNow]);

  let statusText = 'Saves as you write';
  if (status === 'saving') {
    statusText = 'Saving…';
  } else if (status === 'saved') {
    statusText = 'Saved';
  } else if (status === 'error') {
    statusText = "Couldn't save. Keep this tab open and copy your words.";
  }

  return {
    content,
    hasContent,
    promptId,
    status,
    statusText,
    setContent,
    setPromptId,
    flush: persistNow,
    resetDraft,
  };
}
