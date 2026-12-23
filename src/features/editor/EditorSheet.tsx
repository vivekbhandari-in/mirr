import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  PenTool,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Sheet } from '../../components/Sheet';
import { getPromptById, JOURNAL_PROMPTS } from '../../data/prompts';
import { getDailyWhisper } from '../../data/whispers';
import { addDaysToKey, formatDisplayDate, getTodayKey } from '../../services/date';
import type { JournalEntry } from '../../services/db';
import type { SaveEntryInput } from '../../services/entries';
import { TagBar } from '../../components/TagBar';
import { FormatToolbar } from './FormatToolbar';
import {
  applyHeading,
  handleSmartEnter,
  insertDivider,
  toggleCheckboxLine,
  toggleLinePrefix,
  toggleWrap,
  type FormatResult,
  type HeadingLevel,
} from './markdownFormat';
import { RichPreview } from './RichPreview';
import { SketchPad } from './SketchPad';
import { useAutosave } from './useAutosave';

export type EditorMode = 'write' | 'draw' | 'preview';

const MODES: readonly { id: EditorMode; label: string }[] = [
  { id: 'write', label: 'Write' },
  { id: 'draw', label: 'Draw' },
  { id: 'preview', label: 'Preview' },
] as const;

interface EditorSheetProps {
  open: boolean;
  date: string | null;
  initialEntry: JournalEntry | undefined;
  initialMode?: EditorMode;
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
  initialMode = 'write',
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
  const [mode, setMode] = useState<EditorMode>(initialMode);
  const [promptsOpen, setPromptsOpen] = useState(showPromptsInitially);
  const [sealPickerOpen, setSealPickerOpen] = useState(false);
  const [tags, setTags] = useState<string[]>(initialEntry?.tags ?? []);
  const [sealedUntil, setSealedUntil] = useState<string | null>(
    initialEntry?.sealedUntil ?? null,
  );
  const [sketchDataUrl, setSketchDataUrl] = useState<string | null>(
    initialEntry?.sketchDataUrl ?? null,
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [hasExistingEntry, setHasExistingEntry] = useState(Boolean(initialEntry));
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev' | null>(null);
  const [turnKey, setTurnKey] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const closingRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const sealedUntilRef = useRef<string | null>(initialEntry?.sealedUntil ?? null);
  const sketchRef = useRef<string | null>(initialEntry?.sketchDataUrl ?? null);
  const tagsRef = useRef<string[]>(initialEntry?.tags ?? []);

  sealedUntilRef.current = sealedUntil;
  sketchRef.current = sketchDataUrl;
  tagsRef.current = tags;

  const autosave = useAutosave({
    date,
    active: open,
    initialContent: initialEntry?.content ?? '',
    initialPromptId: initialPromptId ?? initialEntry?.promptId,
    saveFn: (input) =>
      saveEntry({
        ...input,
        tags: tagsRef.current,
        sealedUntil: sealedUntilRef.current,
        sketchDataUrl: sketchRef.current,
      }),
    onSaved: (saved, savedDate) => {
      setHasExistingEntry(Boolean(saved));
      onEntrySaved(saved, savedDate);
    },
  });

  useEffect(() => {
    if (open && date) {
      closingRef.current = false;
      setMode(initialMode);
      setHasExistingEntry(Boolean(initialEntry));
      setPromptsOpen(showPromptsInitially || Boolean(initialPromptId));
      setSealPickerOpen(false);
      setTags(initialEntry?.tags ?? []);
      tagsRef.current = initialEntry?.tags ?? [];
      setSealedUntil(initialEntry?.sealedUntil ?? null);
      sealedUntilRef.current = initialEntry?.sealedUntil ?? null;
      setSketchDataUrl(initialEntry?.sketchDataUrl ?? null);
      sketchRef.current = initialEntry?.sketchDataUrl ?? null;
      autosave.resetDraft(
        initialEntry?.content ?? '',
        initialPromptId ?? initialEntry?.promptId,
      );
      if (initialMode === 'write') {
        const timer = window.setTimeout(() => {
          textareaRef.current?.focus();
        }, 260);
        return () => window.clearTimeout(timer);
      }
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date, initialEntry?.id, initialMode, initialPromptId, showPromptsInitially]);

  const applyFormatResult = (result: FormatResult) => {
    autosave.setContent(result.value);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(result.selectionStart, result.selectionEnd);
    });
  };

  const withSelection = (
    fn: (value: string, start: number, end: number) => FormatResult,
  ) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? autosave.content.length;
    const end = el?.selectionEnd ?? autosave.content.length;
    applyFormatResult(fn(autosave.content, start, end));
  };

  const handleHeading = (level: HeadingLevel) => {
    withSelection((val, start) => applyHeading(val, start, level));
  };

  const handleBold = () => {
    withSelection((val, start, end) => toggleWrap(val, { start, end }, '**'));
  };

  const handleItalic = () => {
    withSelection((val, start, end) => toggleWrap(val, { start, end }, '*'));
  };

  const handleHighlight = () => {
    withSelection((val, start, end) => toggleWrap(val, { start, end }, '=='));
  };

  const handleTagsChange = (nextTags: string[]) => {
    setTags(nextTags);
    tagsRef.current = nextTags;
    if (!date) return;
    if (autosave.content.trim().length > 0 || Boolean(sketchRef.current)) {
      void saveEntry({
        date,
        content: autosave.content,
        promptId: autosave.promptId,
        tags: nextTags,
        sealedUntil: sealedUntilRef.current,
        sketchDataUrl: sketchRef.current,
      }).then((saved) => {
        setHasExistingEntry(Boolean(saved));
        onEntrySaved(saved, date);
      });
    }
  };

  const handleCheckbox = () => {
    withSelection((val, start) => toggleLinePrefix(val, start, '- [ ] '));
  };

  const handleBullet = () => {
    withSelection((val, start) => toggleLinePrefix(val, start, '- '));
  };

  const handleQuote = () => {
    withSelection((val, start) => toggleLinePrefix(val, start, '> '));
  };

  const handleDivider = () => {
    withSelection((val, start, end) => insertDivider(val, { start, end }));
  };

  const handleTogglePreviewCheckbox = (lineIndex: number) => {
    const nextContent = toggleCheckboxLine(autosave.content, lineIndex);
    autosave.setContent(nextContent);
  };

  const handleSketchChange = (nextDataUrl: string | null) => {
    setSketchDataUrl(nextDataUrl);
    sketchRef.current = nextDataUrl;
    if (!date) return;
    void saveEntry({
      date,
      content: autosave.content,
      promptId: autosave.promptId,
      sealedUntil: sealedUntilRef.current,
      sketchDataUrl: nextDataUrl,
    }).then((saved) => {
      setHasExistingEntry(Boolean(saved));
      onEntrySaved(saved, date);
    });
  };

  const handleClose = async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    textareaRef.current?.blur();
    const result = await autosave.flush();
    onClose({
      saved: result.ok,
      hadContent: result.hadContent || Boolean(sketchRef.current),
    });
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
    if (date && (autosave.content.trim().length > 0 || Boolean(sketchRef.current))) {
      const saved = await saveEntry({
        date,
        content: autosave.content,
        promptId: autosave.promptId,
        sealedUntil: nextSealDate,
        sketchDataUrl: sketchRef.current,
      });
      setHasExistingEntry(Boolean(saved));
      onEntrySaved(saved, date);
    }
  };

  const handleTextareaKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      handleBold();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'i') {
      event.preventDefault();
      handleItalic();
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      const smart = handleSmartEnter(autosave.content, {
        start: event.currentTarget.selectionStart,
        end: event.currentTarget.selectionEnd,
      });
      if (smart) {
        event.preventDefault();
        applyFormatResult(smart);
      }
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
    setSketchDataUrl(null);
    sketchRef.current = null;
    onClose({ saved: false, hadContent: false, deleted: true });
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (mode === 'draw') return;
    const touch = event.touches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (mode === 'draw') return;
    const start = swipeStartRef.current;
    const touch = event.changedTouches[0];
    swipeStartRef.current = null;
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 68 || Math.abs(dy) > Math.abs(dx) * 0.6) return;

    if (dx > 0 && prevDate) {
      void handleTurnToDate(prevDate, 'prev');
    } else if (dx < 0 && nextDate) {
      void handleTurnToDate(nextDate, 'next');
    }
  };

  const activePrompt = getPromptById(autosave.promptId);
  const canDelete =
    hasExistingEntry || autosave.content.trim().length > 0 || Boolean(sketchDataUrl);
  const displayDate = date ? formatDisplayDate(date) : '';
  const todayKey = getTodayKey();
  const minSealDate = addDaysToKey(todayKey, 1);
  const isSealedFuture = Boolean(sealedUntil && sealedUntil > todayKey);
  const placeholderText = date ? getDailyWhisper(date) : "What's on your mind?";
  const activeModeIndex = MODES.findIndex((m) => m.id === mode);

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
        maxWidthClass="md:max-w-[760px]"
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

        {/* Calm mode switcher (Write / Draw / Preview) + Prompt / Seal / Page-turn */}
        <div
          className="flex flex-none flex-wrap items-center justify-between gap-2 border-t pt-3"
          style={{ borderColor: 'var(--line)' }}
        >
          <div
            role="tablist"
            aria-label="Editor mode"
            className="relative flex rounded-full border p-1"
            style={{ borderColor: 'var(--line)', backgroundColor: 'var(--bg)' }}
          >
            <span
              aria-hidden="true"
              className="mode-pill-slider pointer-events-none absolute top-1 bottom-1 left-1 rounded-full"
              style={{
                width: `calc((100% - 8px) / ${MODES.length})`,
                backgroundColor: 'var(--ink)',
                transform: `translateX(${activeModeIndex * 100}%)`,
              }}
            />
            {MODES.map((m) => {
              const selected = m.id === mode;
              const Icon =
                m.id === 'write' ? Type : m.id === 'draw' ? PenTool : Eye;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setMode(m.id)}
                  className="relative z-10 flex h-10 min-h-[40px] min-w-[74px] items-center justify-center gap-1.5 rounded-full border-0 bg-transparent px-3 whitespace-nowrap sm:min-w-[84px]"
                  style={{
                    fontSize: 'var(--text-sm)',
                    fontWeight: selected ? 500 : 400,
                    color: selected ? 'var(--bg)' : 'var(--muted)',
                  }}
                >
                  <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {mode === 'write' && (
              <button
                type="button"
                onClick={() => setPromptsOpen((prev) => !prev)}
                aria-expanded={promptsOpen}
                aria-label="Prompt"
                className={`${promptsOpen ? '' : 'ghost-btn'} flex h-11 min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border px-3`}
                style={{
                  borderColor: promptsOpen ? 'var(--ink)' : 'var(--line)',
                  backgroundColor: promptsOpen ? 'var(--ink)' : 'transparent',
                  color: promptsOpen ? 'var(--bg)' : 'var(--muted)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">Prompt</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSealPickerOpen((prev) => !prev)}
              aria-expanded={sealPickerOpen}
              aria-label={isSealedFuture ? 'Sealed capsule settings' : 'Seal'}
              className={`${!isSealedFuture ? 'ghost-btn' : ''} flex h-11 min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border px-3`}
              style={{
                borderColor: isSealedFuture ? 'var(--ink)' : 'var(--line)',
                backgroundColor: isSealedFuture ? 'var(--ink)' : 'transparent',
                color: isSealedFuture ? 'var(--bg)' : 'var(--muted)',
                fontSize: 'var(--text-sm)',
              }}
            >
              <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">
                {isSealedFuture && sealedUntil
                  ? formatDisplayDate(sealedUntil, { day: 'numeric', month: 'short' })
                  : 'Seal'}
              </span>
            </button>

            {(prevDate || nextDate) && (
              <div className="flex items-center" role="group" aria-label="Turn pages">
                <button
                  type="button"
                  disabled={!prevDate}
                  aria-label="Previous page"
                  onClick={() => prevDate && void handleTurnToDate(prevDate, 'prev')}
                  className="ghost-btn flex h-11 min-h-[44px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
                  style={{
                    color: 'var(--muted)',
                    opacity: prevDate ? 1 : 0.25,
                  }}
                >
                  <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!nextDate}
                  aria-label="Next page"
                  onClick={() => nextDate && void handleTurnToDate(nextDate, 'next')}
                  className="ghost-btn flex h-11 min-h-[44px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
                  style={{
                    color: 'var(--muted)',
                    opacity: nextDate ? 1 : 0.25,
                  }}
                >
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        {sealPickerOpen && (
          <div
            className="editor-mode-enter flex flex-none flex-wrap items-center justify-between gap-3 rounded-[16px] border px-4 py-3"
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
                className="min-h-[44px] rounded-[12px] border px-3"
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
                  className="ghost-btn min-h-[44px] rounded-full border-0 bg-transparent px-3"
                  style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
                >
                  Unseal
                </button>
              )}
            </div>
          </div>
        )}

        {mode === 'write' && promptsOpen && (
          <div
            role="group"
            aria-label="Optional writing prompts"
            className="editor-mode-enter no-scrollbar flex flex-none gap-2 overflow-x-auto pb-1 md:flex-wrap"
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
                  className={`${!selected ? 'ghost-btn' : ''} min-h-[44px] min-w-0 flex-none whitespace-nowrap rounded-full border px-4`}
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
          key={`${turnKey}-${mode}`}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className={`editor-mode-enter flex min-h-0 flex-1 flex-col gap-2.5 ${pageTurnClass}`}
        >
          {mode === 'write' && (
            <>
              <FormatToolbar
                onHeading={handleHeading}
                onBold={handleBold}
                onItalic={handleItalic}
                onHighlight={handleHighlight}
                onCheckbox={handleCheckbox}
                onBullet={handleBullet}
                onQuote={handleQuote}
                onDivider={handleDivider}
              />

              <TagBar tags={tags} onChange={handleTagsChange} />

              {activePrompt && (
                <div className="flex flex-none items-center justify-between gap-2">
                  <p
                    className="font-serif-italic"
                    style={{ fontSize: 'var(--text-base)', color: 'var(--muted)' }}
                  >
                    {activePrompt.text}
                  </p>
                  <button
                    type="button"
                    onClick={() => autosave.setPromptId(undefined)}
                    className="ghost-btn min-h-[44px] min-w-[44px] rounded-full border-0 bg-transparent px-3"
                    style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
                  >
                    Clear
                  </button>
                </div>
              )}

              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
                <textarea
                  ref={textareaRef}
                  value={autosave.content}
                  onChange={(event) => autosave.setContent(event.target.value)}
                  onKeyDown={handleTextareaKeyDown}
                  placeholder={placeholderText}
                  aria-label="Journal entry"
                  className="min-h-[180px] w-full flex-1 resize-none border-0 bg-transparent py-1 outline-none placeholder:opacity-65"
                  style={{
                    fontSize: 'var(--text-base)',
                    lineHeight: 1.9,
                    color: 'var(--ink)',
                  }}
                />

                {sketchDataUrl && (
                  <button
                    type="button"
                    onClick={() => setMode('draw')}
                    aria-label="Edit sketch"
                    className="paper-note-btn flex flex-none items-center gap-3 rounded-[16px] p-2.5 text-left"
                  >
                    <img
                      src={sketchDataUrl}
                      alt="Sketch preview"
                      className="sketch-ink-layer h-14 w-20 flex-none rounded-[10px] border object-contain"
                      style={{ borderColor: 'var(--line)' }}
                    />
                    <span
                      style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
                    >
                      Sketch attached · tap to draw or erase
                    </span>
                  </button>
                )}
              </div>
            </>
          )}

          {mode === 'draw' && (
            <SketchPad
              initialDataUrl={sketchDataUrl ?? undefined}
              onChange={handleSketchChange}
            />
          )}

          {mode === 'preview' && (
            <RichPreview
              content={autosave.content}
              sketchDataUrl={sketchDataUrl ?? undefined}
              onToggleCheckbox={handleTogglePreviewCheckbox}
              onEditSketch={() => setMode('draw')}
              onSwitchToWrite={() => setMode('write')}
            />
          )}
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
