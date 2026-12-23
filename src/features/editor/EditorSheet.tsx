import { Check, ChevronLeft, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Sheet } from '../../components/Sheet';
import { getPromptById, JOURNAL_PROMPTS } from '../../data/prompts';
import { formatDisplayDate } from '../../services/date';
import type { JournalEntry } from '../../services/db';
import type { SaveEntryInput } from '../../services/entries';
import { useAutosave } from './useAutosave';

interface EditorSheetProps {
  open: boolean;
  date: string | null;
  initialEntry: JournalEntry | undefined;
  initialPromptId?: string;
  showPromptsInitially?: boolean;
  saveEntry: (input: SaveEntryInput) => Promise<JournalEntry | null>;
  onEntrySaved: (entry: JournalEntry | null, date: string) => void;
  onDeleteEntry: (date: string) => Promise<void>;
  onClose: (result: { saved: boolean; hadContent: boolean; deleted?: boolean }) => void;
}

export function EditorSheet({
  open,
  date,
  initialEntry,
  initialPromptId,
  showPromptsInitially = false,
  saveEntry,
  onEntrySaved,
  onDeleteEntry,
  onClose,
}: EditorSheetProps) {
  const [promptsOpen, setPromptsOpen] = useState(showPromptsInitially);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [hasExistingEntry, setHasExistingEntry] = useState(Boolean(initialEntry));
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const closingRef = useRef(false);

  const autosave = useAutosave({
    date,
    active: open,
    initialContent: initialEntry?.content ?? '',
    initialPromptId: initialPromptId ?? initialEntry?.promptId,
    saveFn: saveEntry,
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
      autosave.resetDraft(
        initialEntry?.content ?? '',
        initialPromptId ?? initialEntry?.promptId,
      );
      const timer = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 280);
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

  useEffect(() => {
    if (!open || confirmDeleteOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void handleClose();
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
    onClose({ saved: false, hadContent: false, deleted: true });
  };

  const activePrompt = getPromptById(autosave.promptId);
  const canDelete = hasExistingEntry || autosave.content.trim().length > 0;
  const displayDate = date ? formatDisplayDate(date) : '';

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

        <div className="flex flex-none items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--line)' }}>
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
            <span>{promptsOpen ? 'Hide prompts' : 'Need a prompt?'}</span>
          </button>

          {activePrompt && (
            <button
              type="button"
              onClick={() => autosave.setPromptId(undefined)}
              className="ghost-btn min-h-[48px] min-w-[48px] rounded-full border-0 bg-transparent px-4"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
            >
              Clear
            </button>
          )}
        </div>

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

        {activePrompt && (
          <p
            className="font-serif-italic flex-none pt-1"
            style={{ fontSize: 'var(--text-base)', color: 'var(--muted)' }}
          >
            {activePrompt.text}
          </p>
        )}

        <textarea
          ref={textareaRef}
          value={autosave.content}
          onChange={(event) => autosave.setContent(event.target.value)}
          placeholder="What's on your mind?"
          aria-label="Journal entry"
          className="w-full flex-1 resize-none border-0 bg-transparent py-2 outline-none placeholder:opacity-60"
          style={{
            fontSize: 'var(--text-base)',
            lineHeight: 1.9,
            color: 'var(--ink)',
          }}
        />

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
            Keep this page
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
