import {
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Lock,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Sheet } from '../../components/Sheet';
import { TagBar } from '../../components/TagBar';
import { getPromptById, JOURNAL_PROMPTS } from '../../data/prompts';
import { getDailyWhisper } from '../../data/whispers';
import { addDaysToKey, formatDisplayDate, getTodayKey } from '../../services/date';
import type { BlockAnnotationRecord, JournalEntry } from '../../services/db';
import type { SaveEntryInput } from '../../services/entries';
import { AnnotationOverlay } from './AnnotationOverlay';
import { KeyboardGlassBar } from './KeyboardGlassBar';
import {
  NotionEditor,
  type EditorSelectionState,
  type NotionEditorHandle,
} from './NotionEditor';
import { SketchPad } from './SketchPad';
import { useAutosave } from './useAutosave';
import { useKeyboardOffset } from './useKeyboardOffset';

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
  registerFlushHandler?: (handler: (() => Promise<void>) | null) => void;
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
  registerFlushHandler,
  onClose,
}: EditorSheetProps) {
  const [drawOpen, setDrawOpen] = useState(initialMode === 'draw');
  const [annotateOpen, setAnnotateOpen] = useState(false);
  const [arrangeMode, setArrangeMode] = useState(false);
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
  const [hasBlockStrokes, setHasBlockStrokes] = useState<boolean>(
    Boolean(initialEntry?.blockAnnotations && initialEntry.blockAnnotations.length > 0),
  );
  const [sketchPosition, setSketchPosition] = useState<'top' | 'bottom'>(
    initialEntry?.sketchPosition ?? 'top',
  );
  const [doodleDragY, setDoodleDragY] = useState<number | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [hasExistingEntry, setHasExistingEntry] = useState(Boolean(initialEntry));
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev' | null>(null);
  const [sessionId, setSessionId] = useState(0);
  const [selectionState, setSelectionState] = useState<EditorSelectionState>({
    hasSelection: false,
    activeBlockType: 'p',
    canUndo: false,
    canRedo: false,
    isFocused: false,
  });

  const editorRef = useRef<NotionEditorHandle | null>(null);
  const activeSessionRef = useRef<string | null>(open && date ? `${date}` : null);
  const closingRef = useRef(false);
  const lastSavedRef = useRef<JournalEntry | null | undefined>(undefined);
  const sealedUntilRef = useRef<string | null>(initialEntry?.sealedUntil ?? null);
  const sketchRef = useRef<string | null>(initialEntry?.sketchDataUrl ?? null);
  const annotationRef = useRef<string | null>(initialEntry?.annotationDataUrl ?? null);
  const blockAnnotationsRef = useRef<BlockAnnotationRecord[]>(
    initialEntry?.blockAnnotations ?? [],
  );
  const sketchPositionRef = useRef<'top' | 'bottom'>(initialEntry?.sketchPosition ?? 'top');
  const tagsRef = useRef<string[]>(initialEntry?.tags ?? []);
  const contentRef = useRef<string>(initialEntry?.content ?? '');
  const doodleDragStartRef = useRef<number | null>(null);

  const keyboardOffset = useKeyboardOffset(open && !annotateOpen);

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
    syncContentState: false,
    // Omit sketchDataUrl/annotationDataUrl on text-only autosaves so large PNG
    // Base64 strings aren't rewritten to IndexedDB every 400ms while typing.
    // entriesService.saveEntry preserves existing image fields when omitted.
    saveFn: (input) =>
      saveEntry({
        ...input,
        tags: tagsRef.current,
        sealedUntil: sealedUntilRef.current,
        sketchPosition: sketchPositionRef.current,
        blockAnnotations:
          blockAnnotationsRef.current.length > 0 ? blockAnnotationsRef.current : null,
      }),
    onSaved: (saved) => {
      lastSavedRef.current = saved;
      const exists = Boolean(saved);
      setHasExistingEntry((prev) => (prev === exists ? prev : exists));
    },
  });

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
    lastSavedRef.current = undefined;
    setDrawOpen(initialMode === 'draw');
    setAnnotateOpen(false);
    setArrangeMode(false);
    setPromptsOpen(false);
    setSealPickerOpen(false);
    setHasExistingEntry(Boolean(initialEntry));

    const nextTags = initialEntry?.tags ?? [];
    const nextSeal = initialEntry?.sealedUntil ?? null;
    const nextSketch = initialEntry?.sketchDataUrl ?? null;
    const nextAnnotation = initialEntry?.annotationDataUrl ?? null;
    const nextBlockAnnotations = initialEntry?.blockAnnotations ?? [];
    const nextPos = initialEntry?.sketchPosition ?? 'top';

    setTags(nextTags);
    tagsRef.current = nextTags;
    setSealedUntil(nextSeal);
    sealedUntilRef.current = nextSeal;
    setSketchDataUrl(nextSketch);
    sketchRef.current = nextSketch;
    setAnnotationDataUrl(nextAnnotation);
    annotationRef.current = nextAnnotation;
    blockAnnotationsRef.current = nextBlockAnnotations;
    setHasBlockStrokes(nextBlockAnnotations.length > 0);
    setSketchPosition(nextPos);
    sketchPositionRef.current = nextPos;
    contentRef.current = initialEntry?.content ?? '';

    autosave.resetDraft(initialEntry?.content ?? '', initialEntry?.promptId);
    setSessionId((prev) => prev + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date]);

  // Hydrate binary sketch/annotation Blobs when loaded lazily for the active date
  useEffect(() => {
    if (!open || !date || !initialEntry || initialEntry.date !== date) return;
    if (initialEntry.sketchDataUrl && !sketchRef.current) {
      setSketchDataUrl(initialEntry.sketchDataUrl);
      sketchRef.current = initialEntry.sketchDataUrl;
    }
    if (initialEntry.annotationDataUrl && !annotationRef.current) {
      setAnnotationDataUrl(initialEntry.annotationDataUrl);
      annotationRef.current = initialEntry.annotationDataUrl;
    }
  }, [open, date, initialEntry]);

  useEffect(() => {
    if (!registerFlushHandler) return;
    if (!open) {
      registerFlushHandler(null);
      return;
    }
    registerFlushHandler(async () => {
      editorRef.current?.flushPending();
      await autosave.flush();
    });
    return () => {
      registerFlushHandler(null);
    };
  }, [open, registerFlushHandler, autosave.flush]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setAnnotateOpen(false);
    setArrangeMode(false);
    editorRef.current?.flushPending();
    editorRef.current?.blur();
    const result = await autosave.flush();
    if (date && lastSavedRef.current !== undefined) {
      onEntrySaved(lastSavedRef.current, date);
    }
    onClose({
      saved: result.ok,
      hadContent:
        result.hadContent ||
        Boolean(sketchRef.current) ||
        Boolean(annotationRef.current) ||
        blockAnnotationsRef.current.length > 0,
    });
  };

  const handleTurnToDate = async (targetDate: string, direction: 'prev' | 'next') => {
    if (!onNavigateDate || closingRef.current || !date) return;
    setAnnotateOpen(false);
    editorRef.current?.flushPending();
    await autosave.flush();
    if (lastSavedRef.current !== undefined) {
      onEntrySaved(lastSavedRef.current, date);
    }
    setTurnDirection(direction);
    onNavigateDate(targetDate);
  };

  const persistMeta = async (patch: {
    tags?: string[];
    sealedUntil?: string | null;
    sketchDataUrl?: string | null;
    sketchPosition?: 'top' | 'bottom';
    annotationDataUrl?: string | null;
    blockAnnotations?: BlockAnnotationRecord[] | null;
  }) => {
    if (!date) return;
    // Always flush any buffered keystrokes before writing metadata so stale
    // contentRef never overwrites just-typed text in IndexedDB.
    editorRef.current?.flushPending();
    const nextTags = patch.tags !== undefined ? patch.tags : tagsRef.current;
    const nextSeal =
      patch.sealedUntil !== undefined ? patch.sealedUntil : sealedUntilRef.current;
    const nextSketch =
      patch.sketchDataUrl !== undefined ? patch.sketchDataUrl : sketchRef.current;
    const nextAnnotation =
      patch.annotationDataUrl !== undefined
        ? patch.annotationDataUrl
        : annotationRef.current;
    const nextBlockAnnotations =
      patch.blockAnnotations !== undefined
        ? patch.blockAnnotations
        : blockAnnotationsRef.current.length > 0
          ? blockAnnotationsRef.current
          : null;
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
      blockAnnotations: nextBlockAnnotations,
    });
    lastSavedRef.current = saved;
    setHasExistingEntry(Boolean(saved));
    onEntrySaved(saved, date);
  };

  const handleSketchChange = (nextDataUrl: string | null) => {
    setSketchDataUrl(nextDataUrl);
    sketchRef.current = nextDataUrl;
    void persistMeta({ sketchDataUrl: nextDataUrl });
  };

  const handleBlockAnnotationsChange = useCallback(
    (records: BlockAnnotationRecord[]) => {
      blockAnnotationsRef.current = records;
      setHasBlockStrokes(records.length > 0);
      void persistMeta({
        blockAnnotations: records.length > 0 ? records : null,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [date],
  );

  const handleTagsChange = (nextTags: string[]) => {
    setTags(nextTags);
    tagsRef.current = nextTags;
    editorRef.current?.flushPending();
    if (
      contentRef.current.trim().length > 0 ||
      Boolean(sketchRef.current) ||
      Boolean(annotationRef.current) ||
      blockAnnotationsRef.current.length > 0
    ) {
      void persistMeta({ tags: nextTags });
    }
  };

  const handleSealChange = async (nextSealDate: string | null) => {
    setSealedUntil(nextSealDate);
    sealedUntilRef.current = nextSealDate;
    editorRef.current?.flushPending();
    if (
      contentRef.current.trim().length > 0 ||
      Boolean(sketchRef.current) ||
      Boolean(annotationRef.current) ||
      blockAnnotationsRef.current.length > 0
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
        editorRef.current?.flushPending();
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
    setSketchPosition('top');
    sketchPositionRef.current = 'top';
    setAnnotationDataUrl(null);
    annotationRef.current = null;
    blockAnnotationsRef.current = [];
    setHasBlockStrokes(false);
    setTags([]);
    tagsRef.current = [];
    setAnnotateOpen(false);
    onClose({ saved: false, hadContent: false, deleted: true });
  };

  const activePrompt = getPromptById(autosave.promptId);
  const hasAnyContent =
    autosave.hasContent ||
    Boolean(sketchDataUrl) ||
    Boolean(annotationDataUrl) ||
    hasBlockStrokes;

  const handleEditorMarkdownChange = useCallback(
    (nextMd: string) => {
      contentRef.current = nextMd;
      autosave.setContent(nextMd);
    },
    [autosave.setContent], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleBarUndo = useCallback(() => editorRef.current?.undo(), []);
  const handleBarRedo = useCallback(() => editorRef.current?.redo(), []);
  const handleBarToggleDraw = useCallback(() => {
    editorRef.current?.flushPending();
    editorRef.current?.blur();
    setAnnotateOpen(false);
    setArrangeMode(false);
    setDrawOpen((prev) => !prev);
  }, []);
  const handleBarToggleAnnotate = useCallback(() => {
    editorRef.current?.flushPending();
    editorRef.current?.blur();
    setDrawOpen(false);
    setArrangeMode(false);
    setAnnotateOpen((prev) => !prev);
  }, []);
  const handleBarToggleArrange = useCallback(() => {
    setAnnotateOpen(false);
    setArrangeMode((prev) => !prev);
  }, []);
  const handleBarTogglePrompts = useCallback(() => setPromptsOpen((prev) => !prev), []);
  const handleBarToggleSeal = useCallback(() => setSealPickerOpen((prev) => !prev), []);
  const handleBarBlockType = useCallback(
    (type: 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'todo' | 'bullet' | 'quote' | 'divider') =>
      editorRef.current?.setBlockType(type),
    [],
  );
  const handleBarInsertDivider = useCallback(() => editorRef.current?.insertDivider(), []);
  const handleBarInlineFormat = useCallback(
    (cmd: 'bold' | 'italic' | 'underline' | 'strike' | 'code' | 'highlight') =>
      editorRef.current?.inlineFormat(cmd),
    [],
  );
  const handleBarTextColor = useCallback(
    (color: 'slate' | 'terracotta' | 'sage' | 'ocean' | 'plum' | 'amber' | null) =>
      editorRef.current?.applyTextColor(color),
    [],
  );
  const handleBarDismissKeyboard = useCallback(() => editorRef.current?.blur(), []);
  const handleBarShowKeyboard = useCallback(() => editorRef.current?.focusLast(), []);
  const canDelete = hasExistingEntry || hasAnyContent;
  const displayDate = date ? formatDisplayDate(date) : '';
  const todayKey = getTodayKey();
  const minSealDate = addDaysToKey(todayKey, 1);
  const isSealedFuture = Boolean(sealedUntil && sealedUntil > todayKey);
  const placeholderText = date ? getDailyWhisper(date) : "What's on your mind…";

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
        <div
          aria-hidden="true"
          className="mx-auto -mt-1 mb-1 h-[3.5px] w-9 flex-none rounded-full"
          style={{ backgroundColor: 'color-mix(in srgb, var(--ink) 18%, transparent)' }}
        />

        <header
          aria-hidden={annotateOpen}
          className={`grid flex-none grid-cols-[44px_1fr_44px] items-center text-center transition-opacity duration-150 ease-out ${
            annotateOpen ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={() => void handleClose()}
            aria-label="Back"
            className="header-pill-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center justify-self-start rounded-full"
          >
            <ChevronLeft size={19} strokeWidth={1.85} aria-hidden="true" />
          </button>

          <div className="flex min-w-0 flex-col items-center">
            <div className="flex items-center gap-0.5">
              {prevDate && (
                <button
                  type="button"
                  aria-label="Previous page"
                  onClick={() => void handleTurnToDate(prevDate, 'prev')}
                  className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
                  style={{ color: 'var(--muted)' }}
                >
                  <ChevronLeft size={16} strokeWidth={1.85} aria-hidden="true" />
                </button>
              )}
              <h2
                className="truncate font-semibold tracking-[-0.015em]"
                style={{ fontSize: 'var(--text-base)', color: 'var(--ink)' }}
              >
                {displayDate}
              </h2>
              {nextDate && (
                <button
                  type="button"
                  aria-label="Next page"
                  onClick={() => void handleTurnToDate(nextDate, 'next')}
                  className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
                  style={{ color: 'var(--muted)' }}
                >
                  <ChevronRight size={16} strokeWidth={1.85} aria-hidden="true" />
                </button>
              )}
            </div>
            <p
              role="status"
              aria-live="polite"
              className="flex items-center justify-center gap-1.5 truncate"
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
                <Check size={12} strokeWidth={2.3} aria-hidden="true" style={{ color: 'var(--sage)' }} />
              )}
              <span className="truncate">{autosave.statusText}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            disabled={!canDelete}
            aria-label="Delete entry"
            className="header-pill-btn ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center justify-self-end rounded-full"
            style={{ opacity: canDelete ? 1 : 0.32 }}
          >
            <Trash2 size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </header>

        {/* Clean distraction-free paper canvas with hidden scrollbar & contained overscroll */}
        <div
          key={`session-${sessionId}`}
          className={`no-scrollbar overscroll-contain flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pt-1 pb-28 ${pageTurnClass}`}
        >
          <div className="flex flex-none items-center justify-between gap-2">
            <TagBar tags={tags} onChange={handleTagsChange} />
            {isSealedFuture && sealedUntil && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1"
                style={{
                  backgroundColor: 'var(--ink)',
                  color: 'var(--card)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                <Lock size={11} strokeWidth={2} aria-hidden="true" />
                <span>{formatDisplayDate(sealedUntil, { day: 'numeric', month: 'short' })}</span>
              </span>
            )}
          </div>

          {sealPickerOpen && (
            <div
              className="doodle-drawer-enter flex flex-none flex-wrap items-center justify-between gap-3 rounded-[18px] border px-4 py-3"
              style={{
                borderColor: 'var(--glass-border)',
                backgroundColor: 'var(--card-subtle)',
                boxShadow: 'var(--shadow-soft)',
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
                  className="field-control min-h-[40px] rounded-[12px] px-3"
                  style={{ fontSize: 'var(--text-sm)' }}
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
              className="doodle-drawer-enter no-scrollbar flex flex-none gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap"
            >
              {JOURNAL_PROMPTS.map((prompt) => {
                const selected = autosave.promptId === prompt.id;
                return (
                  <button
                    key={prompt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => autosave.setPromptId(selected ? undefined : prompt.id)}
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

          {arrangeMode && (
            <div
              role="status"
              aria-live="polite"
              className="doodle-drawer-enter flex flex-none items-center justify-between gap-2 rounded-[14px] border px-3 py-1.5"
              style={{
                borderColor: 'var(--pen-blue-soft)',
                backgroundColor: 'var(--pen-blue-soft)',
              }}
            >
              <span
                className="font-medium"
                style={{ fontSize: 'var(--text-sm)', color: 'var(--pen-blue)' }}
              >
                Hold &amp; slide handles to arrange
              </span>
              <button
                type="button"
                onClick={() => setArrangeMode(false)}
                className="min-h-[30px] rounded-full border-0 px-3 font-medium"
                style={{
                  backgroundColor: 'var(--card)',
                  color: 'var(--ink)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                Done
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
                    ? { transform: `translateY(${doodleDragY}px)` }
                    : undefined
                }
                className="doodle-drawer-enter flex flex-none flex-col gap-1.5"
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
                      Move {sketchPosition === 'top' ? 'below text' : 'above text'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawOpen(false)}
                    className="ghost-btn h-7 min-h-[28px] rounded-full border-0 bg-transparent px-2.5 font-medium"
                    style={{ fontSize: 'var(--text-sm)', color: 'var(--pen-blue)' }}
                  >
                    Done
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
                    ? { transform: `translateY(${doodleDragY}px)` }
                    : undefined
                }
                className="drag-item dot-grid-paper flex flex-none items-center gap-0.5 rounded-[16px] border p-1.5"
              >
                <button
                  type="button"
                  onPointerDown={handleDoodleDragStart}
                  aria-label="Hold and slide doodle up or down"
                  className="flex h-9 min-h-[36px] w-7 min-w-[28px] flex-none cursor-grab touch-none items-center justify-center rounded-[10px] border-0 bg-transparent p-0 opacity-45 hover:opacity-100 active:cursor-grabbing"
                  style={{ color: 'var(--muted)' }}
                >
                  <GripVertical size={15} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawOpen(true)}
                  aria-label="Edit saved doodle"
                  className="flex min-w-0 flex-1 items-center justify-center rounded-[10px] border-0 bg-transparent p-0"
                >
                  <img
                    src={sketchDataUrl}
                    alt="Your saved doodle"
                    className="sketch-ink-layer max-h-[160px] w-auto max-w-full rounded-[8px] object-contain"
                  />
                </button>
              </div>
            ) : null;

            const hasDoodle = drawOpen || Boolean(sketchDataUrl);
            const doodleBelowText = sketchPosition === 'bottom' && hasDoodle;

            const textNode = (
              <div
                key="text-layer"
                className={`relative flex flex-col ${doodleBelowText ? '' : 'flex-1'}`}
              >
                <NotionEditor
                  ref={editorRef}
                  key={`notion-${sessionId}-${date ?? ''}`}
                  sessionKey={`notion-${sessionId}-${date ?? ''}`}
                  initialMarkdown={contentRef.current}
                  initialBlockAnnotations={blockAnnotationsRef.current}
                  placeholder={placeholderText}
                  arrangeMode={arrangeMode}
                  compactBottom={doodleBelowText}
                  onChangeMarkdown={handleEditorMarkdownChange}
                  onBlockAnnotationsChange={handleBlockAnnotationsChange}
                  onSelectionStateChange={setSelectionState}
                />
                <AnnotationOverlay
                  active={annotateOpen}
                  headerTitle={displayDate}
                  legacyDataUrl={annotationDataUrl ?? undefined}
                  hasAnyStrokes={hasBlockStrokes || Boolean(annotationDataUrl)}
                  canUndo={selectionState.canUndo}
                  hitTestBlockAt={(cx, cy) =>
                    editorRef.current?.hitTestBlockAt(cx, cy) ?? null
                  }
                  onCommitStroke={(blockId, stroke) =>
                    editorRef.current?.addStrokeToBlock(blockId, stroke)
                  }
                  onEraseNearPoint={(cx, cy) =>
                    editorRef.current?.eraseStrokesNearPoint(cx, cy, 28) ?? false
                  }
                  onLegacyChange={(nextUrl) => {
                    setAnnotationDataUrl(nextUrl);
                    annotationRef.current = nextUrl;
                    void persistMeta({ annotationDataUrl: nextUrl });
                  }}
                  onClearAll={() => {
                    editorRef.current?.clearAllStrokes();
                    if (annotationRef.current) {
                      setAnnotationDataUrl(null);
                      annotationRef.current = null;
                      void persistMeta({ annotationDataUrl: null });
                    }
                  }}
                  onUndo={() => editorRef.current?.undo()}
                  onRedo={() => editorRef.current?.redo()}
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
                {/* Quiet click-to-write spacer BELOW the snug doodle so text & doodle stay tight */}
                <div
                  aria-hidden="true"
                  className="min-h-[80px] flex-1"
                  onClick={() => editorRef.current?.focusLast()}
                />
              </>
            );
          })()}
        </div>
      </Sheet>

      {/* Morphing Liquid-Glass Keyboard Bar (matches uploaded screenshots!) */}
      <KeyboardGlassBar
        visible={open && !annotateOpen && !confirmDeleteOpen}
        keyboardOffset={keyboardOffset}
        keyboardOpen={keyboardOffset > 0 || selectionState.isFocused}
        hasSelection={selectionState.hasSelection}
        activeBlockType={selectionState.activeBlockType}
        canUndo={selectionState.canUndo}
        canRedo={selectionState.canRedo}
        drawOpen={drawOpen}
        annotateOpen={annotateOpen}
        arrangeMode={arrangeMode}
        onUndo={handleBarUndo}
        onRedo={handleBarRedo}
        onToggleDraw={handleBarToggleDraw}
        onToggleAnnotate={handleBarToggleAnnotate}
        onToggleArrange={handleBarToggleArrange}
        onTogglePrompts={handleBarTogglePrompts}
        onToggleSeal={handleBarToggleSeal}
        onBlockType={handleBarBlockType}
        onInsertDivider={handleBarInsertDivider}
        onInlineFormat={handleBarInlineFormat}
        onTextColor={handleBarTextColor}
        onDismissKeyboard={handleBarDismissKeyboard}
        onShowKeyboard={handleBarShowKeyboard}
      />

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
