import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Sheet } from '../../components/Sheet';
import { getPromptById, JOURNAL_PROMPTS } from '../../data/prompts';
import { getDailyWhisper } from '../../data/whispers';
import { addDaysToKey, formatDisplayDate, getTodayKey } from '../../services/date';
import type { JournalEntry } from '../../services/db';
import type { SaveEntryInput } from '../../services/entries';
import { useAutosave } from './useAutosave';

interface EditorSheetProps {
  open: boolean;
  date: string | null;
  initialEntry: JournalEntry | undefined;
  initialPromptId?: string;
  showPromptsInitially?: boolean;
  prevDate?: string | null;
  nextDate?: string | null;
  saveEntry: (input: SaveEntryInput) => Promise<JournalEntry | null>;
  onEntrySaved: (entry: JournalEntry | null, date: string) => void;
  onDeleteEntry: (date: string) => Promise<void>;
  onNavigateDate?: (targetDate: string) => void;
  onClose: (result: { saved: boolean; hadContent: boolean; deleted?: boolean }) => void;
}

export function EditorSheet({
  open,
  date,
  initialEntry,
  initialPromptId,
  showPromptsInitially = false,
  prevDate = null,
  nextDate = null,
  saveEntry,
  onEntrySaved,
  onDeleteEntry,
  onNavigateDate,
  onClose,
}: EditorSheetProps) {
  const [promptsOpen, setPromptsOpen] = useState(showPromptsInitially);
  const [sealPickerOpen, setSealPickerOpen] = useState(false);
  const [sealedUntil, setSealedUntil] = useState<string | null>(
    initialEntry?.sealedUntil ?? null,
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [hasExistingEntry, setHasExistingEntry] = useState(Boolean(initialEntry));
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev' | null>(null);
  const [turnKey, setTurnKey] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const closingRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const sealedUntilRef = useRef<string | null>(initialEntry?.sealedUntil ?? null);

  sealedUntilRef.current = sealedUntil;

  const autosave = useAutosave({
    date,
    active: open,
    initialContent: initialEntry?.content ?? '',
    initialPromptId: initialPromptId ?? initialEntry?.promptId,
    saveFn: (input) =>
      saveEntry({
        ...input,
        sealedUntil: sealedUntilRef.current,
      }),
    onSaved: (saved, savedDate) => {
      setHasExistingEntry(Boolean(saved));
      onEntrySaved(saved, savedDate);
    },
  });

  useEffect(() => {
    if (open && date) {
      closingRef.current = false;
      setHasExistingEntry(Boolean(initialEntry));
      setPromptsOpen(showPromptsInitially || Boolean(initialPromptId));
      setSealPickerOpen(false);
      setSealedUntil(initialEntry?.sealedUntil ?? null);
      sealedUntilRef.current = initialEntry?.sealedUntil ?? null;
      autosave.resetDraft(
        initialEntry?.content ?? '',
        initialPromptId ?? initialEntry?.promptId,
      );
      const timer = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 260);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date, initialEntry?.id, initialPromptId, showPromptsInitially]);

  const handleClose = async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    textareaRef.current?.blur();
    const result = await autosave.flush();
    onClose({ saved: result.ok, hadContent: result.hadContent });
  };

  const handleTurnToDate = async (targetDate: string, direction: 'prev' | 'next') => {
    if (!onNavigateDate || closingRef.current) return;
    await autosave.flush();
    setTurnDirection(direction);
    setTurnKey((prev) => prev + 1);
    onNavigateDate(targetDate);
  };

  const handleSealChange = async (nextSealDate: string | null) => {
    setSealedUntil(nextSealDate);
    sealedUntilRef.current = nextSealDate;
    if (date && autosave.content.trim().length > 0) {
      const saved = await saveEntry({
        date,
        content: autosave.content,
        promptId: autosave.promptId,
        sealedUntil: nextSealDate,
      });
      setHasExistingEntry(Boolean(saved));
      onEntrySaved(saved, date);
    }
  };

  useEffect(() => {
    if (!open || confirmDeleteOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void handleClose();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void autosave.flush();
        return;
      }
      if (event.altKey && event.key === 'ArrowLeft' && prevDate) {
        event.preventDefault();
        void handleTurnToDate(prevDate, 'prev');
        return;
      }
      if (event.altKey && event.key === 'ArrowRight' && nextDate) {
        event.preventDefault();
        void handleTurnToDate(nextDate, 'next');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleConfirmDelete = async () => {
    if (!date) return;
    setConfirmDeleteOpen(false);
    await onDeleteEntry(date);
    autosave.resetDraft('', undefined);
    setHasExistingEntry(false);
    setSealedUntil(null);
    sealedUntilRef.current = null;
    onClose({ saved: false, hadContent: false, deleted: true });
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    const touch = event.changedTouches[0];
    swipeStartRef.current = null;
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    // Ignore vertical scrolls or short nudges.
    if (Math.abs(dx) < 68 || Math.abs(dy) > Math.abs(dx) * 0.6) return;

    if (dx > 0 && prevDate) {
      void handleTurnToDate(prevDate, 'prev');
    } else if (dx < 0 && nextDate) {
      void handleTurnToDate(nextDate, 'next');
    }
  };

  const activePrompt = getPromptById(autosave.promptId);
  const canDelete = hasExistingEntry || autosave.content.trim().length > 0;
  const displayDate = date ? formatDisplayDate(date) : '';
  const todayKey = getTodayKey();
  const minSealDate = addDaysToKey(todayKey, 1);
  const isSealedFuture = Boolean(sealedUntil && sealedUntil > todayKey);
  const placeholderText = date ? getDailyWhisper(date) : "What's on your mind?";

  const pageTurnClass =
    turnDirection === 'next'
      ? 'page-turn-next'
      : turnDirection === 'prev'
        ? 'page-turn-prev'
        : '';

  return (
    <>
      <Sheet
        open={open}
        label={displayDate ? `Journal entry for ${displayDate}` : 'Journal editor'}
        onBackdropClick={() => void handleClose()}
        maxWidthClass="md:max-w-[720px]"
      >
        <header className="grid flex-none grid-cols-[48px_1fr_48px] items-center text-center">
          <button
            type="button"
            onClick={() => void handleClose()}
            aria-label="Back"
            className="ghost-btn flex items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--ink)' }}
          >
            <ChevronLeft size={22} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <h2
              className="truncate font-medium tracking-[-0.01em]"
              style={{ fontSize: 'var(--text-base)', color: 'var(--ink)' }}
            >
              {displayDate}
            </h2>
            <p
              role="status"
              aria-live="polite"
              className="mt-0.5 flex items-center justify-center gap-1.5 truncate"
              style={{
                fontSize: 'var(--text-sm)',
                color: autosave.status === 'error' ? 'var(--ink)' : 'var(--muted)',
                fontWeight: autosave.status === 'error' ? 500 : 400,
              }}
            >
              {autosave.status === 'saving' && (
                <span
                  aria-hidden="true"
                  data-pulsing="true"
                  className="status-dot inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--muted)' }}
                />
              )}
              {autosave.status === 'saved' && (
                <Check size={13} strokeWidth={2} aria-hidden="true" />
              )}
              <span className="truncate">{autosave.statusText}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            disabled={!canDelete}
            aria-label="Delete entry"
            className="ghost-btn flex items-center justify-center rounded-full border-0 bg-transparent"
            style={{
              color: 'var(--muted)',
              opacity: canDelete ? 1 : 0.28,
            }}
          >
            <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>

        <div
          className="flex flex-none flex-wrap items-center justify-between gap-2 border-t pt-3"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPromptsOpen((prev) => !prev)}
              aria-expanded={promptsOpen}
              className="ghost-btn flex min-h-[48px] min-w-0 items-center gap-2 rounded-full border px-4"
              style={{
                borderColor: 'var(--line)',
                color: 'var(--muted)',
                backgroundColor: 'transparent',
                fontSize: 'var(--text-sm)',
              }}
            >
              <Sparkles size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{promptsOpen ? 'Hide prompts' : 'Prompt'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSealPickerOpen((prev) => !prev)}
              aria-expanded={sealPickerOpen}
              className={`${!isSealedFuture ? 'ghost-btn' : ''} flex min-h-[48px] min-w-0 items-center gap-2 rounded-full border px-4`}
              style={{
                borderColor: isSealedFuture ? 'var(--ink)' : 'var(--line)',
                backgroundColor: isSealedFuture ? 'var(--ink)' : 'transparent',
                color: isSealedFuture ? 'var(--bg)' : 'var(--muted)',
                fontSize: 'var(--text-sm)',
              }}
            >
              <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {isSealedFuture && sealedUntil
                  ? `Sealed · ${formatDisplayDate(sealedUntil, { day: 'numeric', month: 'short' })}`
                  : 'Seal'}
              </span>
            </button>
          </div>

          {(prevDate || nextDate) && (
            <div className="flex items-center gap-1" role="group" aria-label="Turn pages">
              <button
                type="button"
                disabled={!prevDate}
                aria-label="Previous page"
                onClick={() => prevDate && void handleTurnToDate(prevDate, 'prev')}
                className="ghost-btn flex items-center justify-center rounded-full border-0 bg-transparent"
                style={{
                  color: 'var(--muted)',
                  opacity: prevDate ? 1 : 0.25,
                }}
              >
                <ChevronLeft size={19} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!nextDate}
                aria-label="Next page"
                onClick={() => nextDate && void handleTurnToDate(nextDate, 'next')}
                className="ghost-btn flex items-center justify-center rounded-full border-0 bg-transparent"
                style={{
                  color: 'var(--muted)',
                  opacity: nextDate ? 1 : 0.25,
                }}
              >
                <ChevronRight size={19} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {sealPickerOpen && (
          <div
            className="flex flex-none flex-wrap items-center justify-between gap-3 rounded-[16px] border px-4 py-3"
            style={{
              borderColor: 'var(--line)',
              backgroundColor: 'var(--bg)',
            }}
          >
            <div className="min-w-0">
              <label
                htmlFor="capsule-date"
                className="block font-medium"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
              >
                Seal until date
              </label>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>
                Tuck this page away in your Journal until then.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="capsule-date"
                type="date"
                min={minSealDate}
                value={sealedUntil ?? ''}
                onChange={(event) => {
                  const val = event.target.value;
                  void handleSealChange(val ? val : null);
                }}
                className="min-h-[48px] rounded-[12px] border px-3"
                style={{
                  borderColor: 'var(--line)',
                  backgroundColor: 'var(--card)',
                  fontSize: 'var(--text-sm)',
                }}
              />
              {sealedUntil && (
                <button
                  type="button"
                  onClick={() => void handleSealChange(null)}
                  className="ghost-btn min-h-[48px] rounded-full border-0 bg-transparent px-3"
                  style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
                >
                  Unseal
                </button>
              )}
            </div>
          </div>
        )}

        {promptsOpen && (
          <div
            role="group"
            aria-label="Optional writing prompts"
            className="no-scrollbar flex flex-none gap-2 overflow-x-auto pb-1 md:flex-wrap"
          >
            {JOURNAL_PROMPTS.map((prompt) => {
              const selected = autosave.promptId === prompt.id;
              return (
                <button
                  key={prompt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    autosave.setPromptId(selected ? undefined : prompt.id);
                    textareaRef.current?.focus();
                  }}
                  className={`${!selected ? 'ghost-btn' : ''} min-h-[48px] min-w-0 flex-none whitespace-nowrap rounded-full border px-4`}
                  style={{
                    fontSize: 'var(--text-sm)',
                    borderColor: selected ? 'var(--ink)' : 'var(--line)',
                    backgroundColor: selected ? 'var(--ink)' : 'transparent',
                    color: selected ? 'var(--bg)' : 'var(--ink)',
                  }}
                >
                  {prompt.text}
                </button>
              );
            })}
          </div>
        )}

        <div
          key={turnKey}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className={`flex min-h-0 flex-1 flex-col gap-2 ${pageTurnClass}`}
        >
          {activePrompt && (
            <div className="flex flex-none items-center justify-between gap-2 pt-1">
              <p
                className="font-serif-italic"
                style={{ fontSize: 'var(--text-base)', color: 'var(--muted)' }}
              >
                {activePrompt.text}
              </p>
              <button
                type="button"
                onClick={() => autosave.setPromptId(undefined)}
                className="ghost-btn min-h-[48px] min-w-[48px] rounded-full border-0 bg-transparent px-3"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
              >
                Clear
              </button>
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={autosave.content}
            onChange={(event) => autosave.setContent(event.target.value)}
            placeholder={placeholderText}
            aria-label="Journal entry"
            className="w-full flex-1 resize-none border-0 bg-transparent py-2 outline-none placeholder:opacity-65"
            style={{
              fontSize: 'var(--text-base)',
              lineHeight: 1.9,
              color: 'var(--ink)',
            }}
          />
        </div>

        <div className="flex flex-none justify-center pt-1">
          <button
            type="button"
            onClick={() => void handleClose()}
            className="min-h-[54px] w-full rounded-full border-0 px-8 font-medium md:w-auto md:min-w-[240px]"
            style={{
              backgroundColor: 'var(--ink)',
              color: 'var(--bg)',
              fontSize: 'var(--text-base)',
            }}
          >
            {isSealedFuture ? 'Seal this page' : 'Keep this page'}
          </button>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmDeleteOpen}
        message="Delete this page? This can't be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
