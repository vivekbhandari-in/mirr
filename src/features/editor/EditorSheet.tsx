import {
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Highlighter,
  Lock,
  PenTool,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Sheet } from '../../components/Sheet';
import { TagBar } from '../../components/TagBar';
import { getPromptById, JOURNAL_PROMPTS } from '../../data/prompts';
import { getDailyWhisper } from '../../data/whispers';
import { addDaysToKey, formatDisplayDate, getTodayKey } from '../../services/date';
import type { JournalEntry } from '../../services/db';
import type { SaveEntryInput } from '../../services/entries';
import { AnnotationOverlay } from './AnnotationOverlay';
import { NotionEditor } from './NotionEditor';
import { SketchPad } from './SketchPad';
import { useAutosave } from './useAutosave';

export type EditorMode = 'write' | 'draw' | 'preview';

interface EditorSheetProps {
  open: boolean;
  date: string | null;
  initialEntry: JournalEntry | undefined;
  initialMode?: EditorMode;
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
  prevDate = null,
  nextDate = null,
  saveEntry,
  onEntrySaved,
  onDeleteEntry,
  onNavigateDate,
  onClose,
}: EditorSheetProps) {
  const [drawOpen, setDrawOpen] = useState(initialMode === 'draw');
  const [annotateOpen, setAnnotateOpen] = useState(false);
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [sealPickerOpen, setSealPickerOpen] = useState(false);
  const [tags, setTags] = useState<string[]>(initialEntry?.tags ?? []);
  const [sealedUntil, setSealedUntil] = useState<string | null>(
    initialEntry?.sealedUntil ?? null,
  );
  const [sketchDataUrl, setSketchDataUrl] = useState<string | null>(
    initialEntry?.sketchDataUrl ?? null,
  );
  const [annotationDataUrl, setAnnotationDataUrl] = useState<string | null>(
    initialEntry?.annotationDataUrl ?? null,
  );
  const [sketchPosition, setSketchPosition] = useState<'top' | 'bottom'>(
    initialEntry?.sketchPosition ?? 'top',
  );
  const [doodleDragY, setDoodleDragY] = useState<number | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [hasExistingEntry, setHasExistingEntry] = useState(Boolean(initialEntry));
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev' | null>(null);
  const [sessionId, setSessionId] = useState(0);

  const activeSessionRef = useRef<string | null>(null);
  const closingRef = useRef(false);
  const sealedUntilRef = useRef<string | null>(initialEntry?.sealedUntil ?? null);
  const sketchRef = useRef<string | null>(initialEntry?.sketchDataUrl ?? null);
  const annotationRef = useRef<string | null>(initialEntry?.annotationDataUrl ?? null);
  const sketchPositionRef = useRef<'top' | 'bottom'>(initialEntry?.sketchPosition ?? 'top');
  const tagsRef = useRef<string[]>(initialEntry?.tags ?? []);
  const contentRef = useRef<string>(initialEntry?.content ?? '');
  const doodleDragStartRef = useRef<number | null>(null);

  sealedUntilRef.current = sealedUntil;
  sketchRef.current = sketchDataUrl;
  annotationRef.current = annotationDataUrl;
  sketchPositionRef.current = sketchPosition;
  tagsRef.current = tags;

  const autosave = useAutosave({
    date,
    active: open,
    initialContent: initialEntry?.content ?? '',
    initialPromptId: initialEntry?.promptId,
    saveFn: (input) =>
      saveEntry({
        ...input,
        tags: tagsRef.current,
        sealedUntil: sealedUntilRef.current,
        sketchDataUrl: sketchRef.current,
        sketchPosition: sketchPositionRef.current,
        annotationDataUrl: annotationRef.current,
      }),
    onSaved: (saved, savedDate) => {
      setHasExistingEntry(Boolean(saved));
      onEntrySaved(saved, savedDate);
    },
  });

  contentRef.current = autosave.content;

  useEffect(() => {
    if (!open || !date) {
      activeSessionRef.current = null;
      return;
    }

    if (activeSessionRef.current === `${date}`) {
      return;
    }

    activeSessionRef.current = `${date}`;
    closingRef.current = false;
    setDrawOpen(initialMode === 'draw');
    setAnnotateOpen(false);
    setPromptsOpen(false);
    setSealPickerOpen(false);
    setHasExistingEntry(Boolean(initialEntry));

    const nextTags = initialEntry?.tags ?? [];
    const nextSeal = initialEntry?.sealedUntil ?? null;
    const nextSketch = initialEntry?.sketchDataUrl ?? null;
    const nextAnnotation = initialEntry?.annotationDataUrl ?? null;
    const nextPos = initialEntry?.sketchPosition ?? 'top';

    setTags(nextTags);
    tagsRef.current = nextTags;
    setSealedUntil(nextSeal);
    sealedUntilRef.current = nextSeal;
    setSketchDataUrl(nextSketch);
    sketchRef.current = nextSketch;
    setAnnotationDataUrl(nextAnnotation);
    annotationRef.current = nextAnnotation;
    setSketchPosition(nextPos);
    sketchPositionRef.current = nextPos;
    contentRef.current = initialEntry?.content ?? '';

    autosave.resetDraft(initialEntry?.content ?? '', initialEntry?.promptId);
    setSessionId((prev) => prev + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date]);

  const handleClose = async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setAnnotateOpen(false);
    const result = await autosave.flush();
    onClose({
      saved: result.ok,
      hadContent:
        result.hadContent || Boolean(sketchRef.current) || Boolean(annotationRef.current),
    });
  };

  const handleTurnToDate = async (targetDate: string, direction: 'prev' | 'next') => {
    if (!onNavigateDate || closingRef.current) return;
    setAnnotateOpen(false);
    await autosave.flush();
    setTurnDirection(direction);
    onNavigateDate(targetDate);
  };

  const persistMeta = async (patch: {
    tags?: string[];
    sealedUntil?: string | null;
    sketchDataUrl?: string | null;
    sketchPosition?: 'top' | 'bottom';
    annotationDataUrl?: string | null;
  }) => {
    if (!date) return;
    const nextTags = patch.tags !== undefined ? patch.tags : tagsRef.current;
    const nextSeal =
      patch.sealedUntil !== undefined ? patch.sealedUntil : sealedUntilRef.current;
    const nextSketch =
      patch.sketchDataUrl !== undefined ? patch.sketchDataUrl : sketchRef.current;
    const nextAnnotation =
      patch.annotationDataUrl !== undefined
        ? patch.annotationDataUrl
        : annotationRef.current;
    const nextPos =
      patch.sketchPosition !== undefined ? patch.sketchPosition : sketchPositionRef.current;

    const saved = await saveEntry({
      date,
      content: contentRef.current,
      promptId: autosave.promptId,
      tags: nextTags,
      sealedUntil: nextSeal,
      sketchDataUrl: nextSketch,
      sketchPosition: nextPos,
      annotationDataUrl: nextAnnotation,
    });
    setHasExistingEntry(Boolean(saved));
    onEntrySaved(saved, date);
  };

  const handleSketchChange = (nextDataUrl: string | null) => {
    setSketchDataUrl(nextDataUrl);
    sketchRef.current = nextDataUrl;
    void persistMeta({ sketchDataUrl: nextDataUrl });
  };

  const handleAnnotationChange = (nextDataUrl: string | null) => {
    setAnnotationDataUrl(nextDataUrl);
    annotationRef.current = nextDataUrl;
    void persistMeta({ annotationDataUrl: nextDataUrl });
  };

  const handleTagsChange = (nextTags: string[]) => {
    setTags(nextTags);
    tagsRef.current = nextTags;
    if (
      contentRef.current.trim().length > 0 ||
      Boolean(sketchRef.current) ||
      Boolean(annotationRef.current)
    ) {
      void persistMeta({ tags: nextTags });
    }
  };

  const handleSealChange = async (nextSealDate: string | null) => {
    setSealedUntil(nextSealDate);
    sealedUntilRef.current = nextSealDate;
    if (
      contentRef.current.trim().length > 0 ||
      Boolean(sketchRef.current) ||
      Boolean(annotationRef.current)
    ) {
      await persistMeta({ sealedUntil: nextSealDate });
    }
  };

  const handleDoodleDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    doodleDragStartRef.current = event.clientY;
    setDoodleDragY(0);

    const handleMove = (moveEvent: PointerEvent) => {
      const startY = doodleDragStartRef.current;
      if (startY === null) return;
      setDoodleDragY(moveEvent.clientY - startY);
    };

    const handleUp = (upEvent: PointerEvent) => {
      const startY = doodleDragStartRef.current;
      doodleDragStartRef.current = null;
      setDoodleDragY(null);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      if (startY === null) return;

      const delta = upEvent.clientY - startY;
      if (sketchPositionRef.current === 'top' && delta > 60) {
        setSketchPosition('bottom');
        sketchPositionRef.current = 'bottom';
        void persistMeta({ sketchPosition: 'bottom' });
      } else if (sketchPositionRef.current === 'bottom' && delta < -60) {
        setSketchPosition('top');
        sketchPositionRef.current = 'top';
        void persistMeta({ sketchPosition: 'top' });
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  useEffect(() => {
    if (!open || confirmDeleteOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (annotateOpen) {
          setAnnotateOpen(false);
        } else {
          void handleClose();
        }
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
    contentRef.current = '';
    setHasExistingEntry(false);
    setSealedUntil(null);
    sealedUntilRef.current = null;
    setSketchDataUrl(null);
    sketchRef.current = null;
    setAnnotationDataUrl(null);
    annotationRef.current = null;
    setTags([]);
    tagsRef.current = [];
    setAnnotateOpen(false);
    onClose({ saved: false, hadContent: false, deleted: true });
  };

  const activePrompt = getPromptById(autosave.promptId);
  const hasAnyContent =
    autosave.content.trim().length > 0 ||
    Boolean(sketchDataUrl) ||
    Boolean(annotationDataUrl);
  const canDelete = hasExistingEntry || hasAnyContent;
  const displayDate = date ? formatDisplayDate(date) : '';
  const todayKey = getTodayKey();
  const minSealDate = addDaysToKey(todayKey, 1);
  const isSealedFuture = Boolean(sealedUntil && sealedUntil > todayKey);
  const placeholderText = date ? getDailyWhisper(date) : 'Write anything…';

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
        maxWidthClass="md:max-w-[780px]"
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
              className="truncate font-semibold tracking-[-0.015em]"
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
                  style={{ backgroundColor: 'var(--sage)' }}
                />
              )}
              {autosave.status === 'saved' && (
                <Check size={13} strokeWidth={2.2} aria-hidden="true" style={{ color: 'var(--sage)' }} />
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
          key={`session-${sessionId}`}
          className={`no-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pt-1 pb-4 ${pageTurnClass}`}
        >
          {/* Minimal quiet action row above writing area */}
          <div
            className="flex flex-none flex-wrap items-center justify-between gap-2 border-t pt-3"
            style={{ borderColor: 'var(--line)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAnnotateOpen(false);
                  setDrawOpen((prev) => !prev);
                }}
                aria-expanded={drawOpen}
                aria-label={drawOpen ? 'Hide drawing pad' : 'Draw'}
                className={`${drawOpen ? '' : 'ghost-btn'} flex h-9 min-h-[36px] items-center gap-1.5 rounded-full border px-3.5 font-medium`}
                style={{
                  borderColor: drawOpen ? 'var(--pen-blue)' : 'var(--line)',
                  backgroundColor: drawOpen ? 'var(--pen-blue-soft)' : 'transparent',
                  color: drawOpen ? 'var(--pen-blue)' : 'var(--ink)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                <PenTool size={14} strokeWidth={1.85} aria-hidden="true" />
                <span>{drawOpen ? 'Done doodle' : sketchDataUrl ? 'Doodle' : 'Draw'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawOpen(false);
                  setAnnotateOpen((prev) => !prev);
                }}
                aria-pressed={annotateOpen}
                aria-label="Draw over text"
                className={`${annotateOpen ? '' : 'ghost-btn'} flex h-9 min-h-[36px] items-center gap-1.5 rounded-full border px-3.5 font-medium`}
                style={{
                  borderColor: annotateOpen ? 'var(--ink)' : 'var(--line)',
                  backgroundColor: annotateOpen
                    ? 'var(--highlighter)'
                    : annotationDataUrl
                      ? 'var(--card-subtle)'
                      : 'transparent',
                  color: annotateOpen ? 'var(--highlighter-text)' : 'var(--ink)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                <Highlighter size={14} strokeWidth={1.9} aria-hidden="true" />
                <span>{annotateOpen ? 'Annotating' : 'Mark text'}</span>
              </button>

              <button
                type="button"
                onClick={() => setPromptsOpen((prev) => !prev)}
                aria-expanded={promptsOpen}
                aria-label="Prompt"
                className={`${promptsOpen ? '' : 'ghost-btn'} flex h-9 min-h-[36px] items-center gap-1.5 rounded-full border px-3.5`}
                style={{
                  borderColor: promptsOpen ? 'var(--ink)' : 'var(--line)',
                  backgroundColor: promptsOpen ? 'var(--ink)' : 'transparent',
                  color: promptsOpen ? 'var(--card)' : 'var(--muted)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                <Sparkles size={13} strokeWidth={1.8} aria-hidden="true" />
                <span>Prompt</span>
              </button>

              <button
                type="button"
                onClick={() => setSealPickerOpen((prev) => !prev)}
                aria-expanded={sealPickerOpen}
                aria-label={isSealedFuture ? 'Sealed capsule settings' : 'Seal'}
                className={`${!isSealedFuture ? 'ghost-btn' : ''} flex h-9 min-h-[36px] items-center gap-1.5 rounded-full border px-3.5`}
                style={{
                  borderColor: isSealedFuture ? 'var(--ink)' : 'var(--line)',
                  backgroundColor: isSealedFuture ? 'var(--ink)' : 'transparent',
                  color: isSealedFuture ? 'var(--card)' : 'var(--muted)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                <Lock size={13} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  {isSealedFuture && sealedUntil
                    ? formatDisplayDate(sealedUntil, { day: 'numeric', month: 'short' })
                    : 'Seal'}
                </span>
              </button>
            </div>

            {(prevDate || nextDate) && (
              <div className="flex items-center" role="group" aria-label="Turn pages">
                <button
                  type="button"
                  disabled={!prevDate}
                  aria-label="Previous page"
                  onClick={() => prevDate && void handleTurnToDate(prevDate, 'prev')}
                  className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
                  style={{ color: 'var(--muted)', opacity: prevDate ? 1 : 0.25 }}
                >
                  <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!nextDate}
                  aria-label="Next page"
                  onClick={() => nextDate && void handleTurnToDate(nextDate, 'next')}
                  className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
                  style={{ color: 'var(--muted)', opacity: nextDate ? 1 : 0.25 }}
                >
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <TagBar tags={tags} onChange={handleTagsChange} />

          {sealPickerOpen && (
            <div
              className="editor-mode-enter flex flex-none flex-wrap items-center justify-between gap-3 rounded-[14px] border px-4 py-3"
              style={{ borderColor: 'var(--line)', backgroundColor: 'var(--card-subtle)' }}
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
                  {hasAnyContent
                    ? 'Tuck this page away in your Journal until then.'
                    : "Write or draw something first so there's a page to seal."}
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
                  className="min-h-[40px] rounded-[12px] border px-3"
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
                    className="ghost-btn min-h-[40px] rounded-full border-0 bg-transparent px-3"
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
              className="editor-mode-enter no-scrollbar flex flex-none gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap"
            >
              {JOURNAL_PROMPTS.map((prompt) => {
                const selected = autosave.promptId === prompt.id;
                return (
                  <button
                    key={prompt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      autosave.setPromptId(selected ? undefined : prompt.id)
                    }
                    className={`${!selected ? 'ghost-btn' : ''} h-9 min-h-[36px] min-w-0 flex-none whitespace-nowrap rounded-full border px-3.5`}
                    style={{
                      fontSize: 'var(--text-sm)',
                      borderColor: selected ? 'var(--ink)' : 'var(--line)',
                      backgroundColor: selected ? 'var(--ink)' : 'transparent',
                      color: selected ? 'var(--card)' : 'var(--ink)',
                    }}
                  >
                    {prompt.text}
                  </button>
                );
              })}
            </div>
          )}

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
                className="ghost-btn h-8 min-h-[32px] min-w-[44px] rounded-full border-0 bg-transparent px-2"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
              >
                Clear
              </button>
            </div>
          )}

          {/* Reorderable Doodle & Annotated Notion text sections */}
          {(() => {
            const doodleNode = drawOpen ? (
              <div
                key="doodle-open"
                data-dragging={doodleDragY !== null}
                style={
                  doodleDragY !== null
                    ? { transform: `translateY(${doodleDragY}px) scale(1.01)` }
                    : undefined
                }
                className="drag-item editor-mode-enter flex flex-none flex-col gap-1.5"
              >
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onPointerDown={handleDoodleDragStart}
                    aria-label="Hold and slide doodle up or down"
                    className="flex h-7 min-h-[28px] cursor-grab touch-none items-center gap-1 rounded-full border-0 bg-transparent px-1 active:cursor-grabbing"
                    style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
                  >
                    <GripVertical size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      Hold to move {sketchPosition === 'top' ? 'below text' : 'above text'}
                    </span>
                  </button>
                </div>
                <SketchPad
                  initialDataUrl={sketchDataUrl ?? undefined}
                  onChange={handleSketchChange}
                />
              </div>
            ) : sketchDataUrl ? (
              <div
                key="doodle-thumb"
                data-dragging={doodleDragY !== null}
                style={
                  doodleDragY !== null
                    ? { transform: `translateY(${doodleDragY}px) scale(1.01)` }
                    : undefined
                }
                className="drag-item dot-grid-paper flex flex-none items-stretch gap-1 rounded-[18px] border p-2"
              >
                <button
                  type="button"
                  onPointerDown={handleDoodleDragStart}
                  aria-label="Hold and slide doodle up or down"
                  className="flex h-auto min-h-[44px] w-7 min-w-[28px] flex-none cursor-grab touch-none items-center justify-center rounded-[10px] border-0 bg-transparent p-0 opacity-45 hover:opacity-100 active:cursor-grabbing"
                  style={{ color: 'var(--muted)' }}
                >
                  <GripVertical size={15} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawOpen(true)}
                  aria-label="Edit saved doodle"
                  className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-[12px] border-0 bg-transparent p-1 text-left"
                >
                  <img
                    src={sketchDataUrl}
                    alt="Your saved doodle"
                    className="sketch-ink-layer max-h-[200px] w-full rounded-[10px] object-contain"
                  />
                  <span
                    className="px-1"
                    style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
                  >
                    Tap to draw · drag handle to move
                  </span>
                </button>
              </div>
            ) : null;

            const textNode = (
              <div key="text-layer" className="relative flex flex-1 flex-col">
                <NotionEditor
                  key={`notion-${sessionId}-${date ?? ''}`}
                  sessionKey={`notion-${sessionId}-${date ?? ''}`}
                  initialMarkdown={autosave.content}
                  placeholder={placeholderText}
                  onChangeMarkdown={(nextMd) => {
                    contentRef.current = nextMd;
                    autosave.setContent(nextMd);
                  }}
                />
                <AnnotationOverlay
                  active={annotateOpen}
                  initialDataUrl={annotationDataUrl ?? undefined}
                  onChange={handleAnnotationChange}
                  onDone={() => setAnnotateOpen(false)}
                />
              </div>
            );

            return sketchPosition === 'top' ? (
              <>
                {doodleNode}
                {textNode}
              </>
            ) : (
              <>
                {textNode}
                {doodleNode}
              </>
            );
          })()}
        </div>

        <div className="flex flex-none justify-center pt-1">
          <button
            type="button"
            onClick={() => void handleClose()}
            className="min-h-[50px] w-full rounded-full border-0 px-8 font-medium md:w-auto md:min-w-[220px]"
            style={{
              backgroundColor: 'var(--ink)',
              color: 'var(--card)',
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
