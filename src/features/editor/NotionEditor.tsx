import { Check, GripVertical, Trash2 } from 'lucide-react';
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { BlockAnnotationRecord, BlockInkStroke } from '../../services/db';
import {
  attachBlockAnnotations,
  extractBlockAnnotations,
  isPointNearStroke,
} from './blockAnnotations';
import { BlockStrokeLayer } from './BlockStrokeLayer';
import {
  blocksToMarkdown,
  createEmptyBlock,
  detectBlockShortcut,
  markdownToBlocks,
  sanitizeInlineHtml,
  type BlockType,
  type CozyInkColor,
  type EditorBlock,
} from './notionBlocks';

export type InlineFormatCmd =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'code'
  | 'highlight';

export interface BlockHitTarget {
  blockId: string;
  rect: DOMRect;
}

export interface NotionEditorHandle {
  undo: () => void;
  redo: () => void;
  setBlockType: (type: BlockType) => void;
  insertDivider: () => void;
  inlineFormat: (cmd: InlineFormatCmd) => void;
  applyTextColor: (color: CozyInkColor | null) => void;
  focusLast: () => void;
  flushPending: () => void;
  blur: () => void;
  hitTestBlockAt: (clientX: number, clientY: number) => BlockHitTarget | null;
  getBlockAnnotations: () => BlockAnnotationRecord[];
  addStrokeToBlock: (blockId: string, stroke: BlockInkStroke) => void;
  eraseStrokesAt: (
    blockId: string,
    normX: number,
    normY: number,
    boxWidth: number,
    boxHeight: number,
    radiusPx?: number,
  ) => boolean;
  eraseStrokesNearPoint: (clientX: number, clientY: number, radiusPx?: number) => boolean;
  clearAllStrokes: () => void;
  hasAnyStrokes: () => boolean;
}

export interface EditorSelectionState {
  hasSelection: boolean;
  activeBlockType: BlockType | 'mixed';
  canUndo: boolean;
  canRedo: boolean;
  isFocused: boolean;
}

interface NotionEditorProps {
  sessionKey: string;
  initialMarkdown: string;
  initialBlockAnnotations?: readonly BlockAnnotationRecord[];
  placeholder: string;
  arrangeMode?: boolean;
  compactBottom?: boolean;
  onChangeMarkdown: (markdown: string) => void;
  onBlockAnnotationsChange?: (records: BlockAnnotationRecord[]) => void;
  onSelectionStateChange?: (state: EditorSelectionState) => void;
}

function getBlockClassAndStyle(type: BlockType, checked?: boolean) {
  switch (type) {
    case 'h1':
      return {
        className: 'font-bold tracking-[-0.028em]',
        style: { fontSize: '26px', lineHeight: 1.25, color: 'var(--ink)' },
        placeholder: 'Heading 1',
      };
    case 'h2':
      return {
        className: 'font-semibold tracking-[-0.02em]',
        style: { fontSize: '21px', lineHeight: 1.3, color: 'var(--ink)' },
        placeholder: 'Heading 2',
      };
    case 'h3':
      return {
        className: 'font-semibold tracking-[-0.015em]',
        style: { fontSize: '18px', lineHeight: 1.35, color: 'var(--ink)' },
        placeholder: 'Heading 3',
      };
    case 'h4':
      return {
        className: 'font-semibold uppercase tracking-[0.06em]',
        style: { fontSize: '13px', lineHeight: 1.45, color: 'var(--muted)' },
        placeholder: 'HEADING 4',
      };
    case 'todo':
      return {
        className: checked ? 'line-through opacity-55' : '',
        style: { fontSize: '16px', lineHeight: 1.65, color: 'var(--ink)' },
        placeholder: 'To-do',
      };
    case 'bullet':
      return {
        className: '',
        style: { fontSize: '16px', lineHeight: 1.7, color: 'var(--ink)' },
        placeholder: 'List item',
      };
    case 'quote':
      return {
        className: 'font-serif-italic',
        style: { fontSize: '16px', lineHeight: 1.75, color: 'var(--muted)' },
        placeholder: 'Empty quote',
      };
    default:
      return {
        className: '',
        style: { fontSize: '16px', lineHeight: 1.75, color: 'var(--ink)' },
        placeholder: '',
      };
  }
}

interface EditableBlockProps {
  block: EditorBlock;
  domSyncVersion: number;
  isOnlyBlock: boolean;
  arrangeMode: boolean;
  isDragging: boolean;
  dragOffsetY: number;
  showDropLineBefore: boolean;
  showDropLineAfter: boolean;
  fallbackPlaceholder: string;
  registerEl: (id: string, el: HTMLDivElement | null) => void;
  registerRowEl: (id: string, el: HTMLDivElement | null) => void;
  onFocus: (id: string) => void;
  onInput: (id: string, el: HTMLDivElement) => void;
  onCompositionStart: () => void;
  onCompositionEnd: (id: string, el: HTMLDivElement) => void;
  onKeyDown: (id: string, event: React.KeyboardEvent<HTMLDivElement>) => void;
  onPaste: (id: string, event: React.ClipboardEvent<HTMLDivElement>) => void;
  onToggleTodo: (id: string) => void;
  onRemoveDivider: (id: string) => void;
  onDragHandlePointerDown: (id: string, event: React.PointerEvent<HTMLButtonElement>) => void;
}

const EditableBlock = memo(function EditableBlock({
  block,
  domSyncVersion,
  isOnlyBlock,
  arrangeMode,
  isDragging,
  dragOffsetY,
  showDropLineBefore,
  showDropLineAfter,
  fallbackPlaceholder,
  registerEl,
  registerRowEl,
  onFocus,
  onInput,
  onCompositionStart,
  onCompositionEnd,
  onKeyDown,
  onPaste,
  onToggleTodo,
  onRemoveDivider,
  onDragHandlePointerDown,
}: EditableBlockProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const lastHtmlRef = useRef<string>(block.html);
  const lastSyncVersionRef = useRef<number>(domSyncVersion);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const forceSync = lastSyncVersionRef.current !== domSyncVersion;
    lastSyncVersionRef.current = domSyncVersion;
    if ((forceSync || document.activeElement !== el) && el.innerHTML !== block.html) {
      el.innerHTML = block.html;
      lastHtmlRef.current = block.html;
    }
  }, [block.id, block.html, domSyncVersion]);

  useEffect(() => {
    const el = elRef.current;
    if (el && el.innerHTML !== lastHtmlRef.current) {
      el.innerHTML = lastHtmlRef.current;
    }
  }, []);

  const dragHandle = arrangeMode ? (
    <button
      type="button"
      tabIndex={-1}
      aria-label="Hold and slide to reorder"
      onPointerDown={(event) => onDragHandlePointerDown(block.id, event)}
      className="mt-[4px] flex h-7 min-h-[28px] w-7 min-w-[28px] flex-none cursor-grab touch-none items-center justify-center rounded-[8px] border-0 bg-transparent p-0 transition-opacity active:cursor-grabbing"
      style={{ color: 'var(--pen-blue)', opacity: 0.85 }}
    >
      <GripVertical size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  ) : null;

  const rowStyle: React.CSSProperties | undefined = isDragging
    ? { transform: `translateY(${dragOffsetY}px) scale(1.01)` }
    : undefined;

  if (block.type === 'divider') {
    return (
      <div
        ref={(node) => registerRowEl(block.id, node)}
        data-dragging={isDragging}
        style={rowStyle}
        className="drag-item group relative flex items-center gap-1 py-2"
      >
        {showDropLineBefore && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 left-7 h-[2px] rounded-full"
            style={{ backgroundColor: 'var(--pen-blue)' }}
          />
        )}
        {dragHandle}
        <hr className="flex-1 border-0 border-t" style={{ borderColor: 'var(--line)' }} />
        <button
          type="button"
          onClick={() => onRemoveDivider(block.id)}
          aria-label="Remove divider"
          className="ghost-btn flex h-7 min-h-[28px] w-7 min-w-[28px] items-center justify-center rounded-full border-0 bg-transparent opacity-45 transition-opacity hover:opacity-100 focus:opacity-100"
          style={{ color: 'var(--muted)' }}
        >
          <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
        </button>
        {showDropLineAfter && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 left-7 h-[2px] rounded-full"
            style={{ backgroundColor: 'var(--pen-blue)' }}
          />
        )}
      </div>
    );
  }

  const meta = getBlockClassAndStyle(block.type, block.checked);
  // Keep the daily whisper prompt ONLY on the very first empty block when nothing is written.
  // Never repeat it on new empty lines after pressing Enter!
  const isEmptyBlock =
    block.html
      .replace(/<br\s*\/?>/gi, '')
      .replace(/&nbsp;/gi, '')
      .replace(/\u00a0/g, '')
      .trim().length === 0;
  const showPlaceholder =
    isEmptyBlock && (isOnlyBlock || block.type !== 'p');
  const placeholderText = block.type === 'p' ? fallbackPlaceholder : meta.placeholder;

  const editable = (
    <div className="relative min-w-0 flex-1">
      <div
        ref={(node) => {
          elRef.current = node;
          registerEl(block.id, node);
        }}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={block.type === 'p' ? 'Journal text' : `${block.type} block`}
        data-placeholder={showPlaceholder ? placeholderText : ''}
        onFocus={() => onFocus(block.id)}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={(event) => {
          lastHtmlRef.current = event.currentTarget.innerHTML;
          onCompositionEnd(block.id, event.currentTarget);
        }}
        onInput={(event) => {
          lastHtmlRef.current = event.currentTarget.innerHTML;
          onInput(block.id, event.currentTarget);
        }}
        onKeyDown={(event) => onKeyDown(block.id, event)}
        onPaste={(event) => onPaste(block.id, event)}
        className={`notion-editable w-full break-words outline-none ${meta.className}`}
        style={meta.style}
      />
      {block.strokes && block.strokes.length > 0 && (
        <BlockStrokeLayer strokes={block.strokes} />
      )}
    </div>
  );

  // Keep the DOM tree structure identical across block types so React never
  // unmounts the contentEditable element (preserving caret & multi-line selection)
  // when toggling between body, headings, checkboxes, bullets, and quotes.
  const isQuote = block.type === 'quote';
  const isTodo = block.type === 'todo';
  const isBullet = block.type === 'bullet';

  const inner = (
    <div
      className={`flex min-w-0 flex-1 items-start ${
        isTodo ? 'gap-2.5' : isBullet ? 'gap-2.5 pl-1' : isQuote ? 'border-l-[3px] pl-3.5' : ''
      }`}
      style={isQuote ? { borderColor: 'var(--ink)' } : undefined}
    >
      {isTodo && (
        <button
          type="button"
          role="checkbox"
          aria-checked={Boolean(block.checked)}
          aria-label={block.checked ? 'Mark unchecked' : 'Mark checked'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleTodo(block.id)}
          data-checked={Boolean(block.checked)}
          className="rich-check-box mt-[4px] flex h-[19px] min-h-[19px] w-[19px] min-w-[19px] flex-none items-center justify-center rounded-[5px] border p-0"
          style={{
            borderColor: block.checked ? 'var(--sage)' : 'var(--muted)',
            backgroundColor: block.checked ? 'var(--sage)' : 'transparent',
            color: '#ffffff',
          }}
        >
          {block.checked && <Check size={12} strokeWidth={2.75} aria-hidden="true" />}
        </button>
      )}
      {isBullet && (
        <span
          aria-hidden="true"
          className="mt-[11px] h-1.5 w-1.5 flex-none rounded-full"
          style={{ backgroundColor: 'var(--ink)' }}
        />
      )}
      {editable}
    </div>
  );

  return (
    <div
      ref={(node) => registerRowEl(block.id, node)}
      data-dragging={isDragging}
      style={rowStyle}
      className={`drag-item relative flex items-start gap-1 ${
        block.type === 'h1' || block.type === 'h2' ? 'pt-2 pb-0.5' : 'py-0.5'
      }`}
    >
      {showDropLineBefore && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 left-7 h-[2px] rounded-full"
          style={{ backgroundColor: 'var(--pen-blue)' }}
        />
      )}
      {dragHandle}
      {inner}
      {showDropLineAfter && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 left-7 h-[2px] rounded-full"
          style={{ backgroundColor: 'var(--pen-blue)' }}
        />
      )}
    </div>
  );
});

function isHtmlEmpty(html: string): boolean {
  return (
    html
      .replace(/<br\s*\/?>/gi, '')
      .replace(/&nbsp;/gi, '')
      .replace(/\u00a0/g, '')
      .trim().length === 0
  );
}

function isWholeHtmlWrappedInTag(html: string, tagName: 'mark' | 'code'): string | null {
  if (!html || typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return null;
  const meaningful = Array.from(root.childNodes).filter(
    (n) => !(n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').length === 0),
  );
  if (meaningful.length !== 1) return null;
  const only = meaningful[0]!;
  if (
    only.nodeType === Node.ELEMENT_NODE &&
    (only as HTMLElement).tagName.toLowerCase() === tagName
  ) {
    return sanitizeInlineHtml((only as HTMLElement).innerHTML);
  }
  return null;
}

function focusElAtEnd(el: HTMLDivElement | null | undefined) {
  if (!el) return;
  el.focus();
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function findDomPositionAtOffset(
  root: HTMLElement,
  targetOffset: number,
): { node: Node; offset: number } | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let remaining = Math.max(0, targetOffset);
  let lastText: Node | null = null;
  let node = walker.nextNode();
  while (node) {
    lastText = node;
    const len = node.textContent?.length ?? 0;
    if (remaining <= len) {
      return { node, offset: remaining };
    }
    remaining -= len;
    node = walker.nextNode();
  }
  if (lastText) {
    return { node: lastText, offset: lastText.textContent?.length ?? 0 };
  }
  return null;
}

function focusElAtOffset(el: HTMLDivElement | null | undefined, targetOffset: number) {
  if (!el) return;
  el.focus();
  const selection = window.getSelection();
  if (!selection) return;

  const pos = findDomPositionAtOffset(el, targetOffset);
  if (pos) {
    const range = document.createRange();
    range.setStart(pos.node, pos.offset);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }

  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(targetOffset <= 0);
  selection.removeAllRanges();
  selection.addRange(range);
}

function removeLeadingCharsPreservingFormat(el: HTMLElement, count: number): string {
  const endPos = findDomPositionAtOffset(el, count);
  if (endPos) {
    const range = document.createRange();
    range.setStart(el, 0);
    range.setEnd(endPos.node, endPos.offset);
    range.deleteContents();
  } else {
    el.innerHTML = '';
  }
  return sanitizeInlineHtml(el.innerHTML);
}

function splitBlockAtCaret(
  el: HTMLElement,
): { beforeHtml: string; afterHtml: string; caretWasAtStart: boolean } | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!el.contains(range.startContainer)) return null;

  if (!range.collapsed) {
    range.deleteContents();
  }

  const prefixRange = document.createRange();
  prefixRange.selectNodeContents(el);
  try {
    prefixRange.setEnd(range.startContainer, range.startOffset);
  } catch {
    return null;
  }
  const caretWasAtStart = prefixRange.toString().length === 0;

  const afterRange = document.createRange();
  afterRange.selectNodeContents(el);
  try {
    afterRange.setStart(range.startContainer, range.startOffset);
  } catch {
    return null;
  }
  const fragment = afterRange.extractContents();
  const temp = document.createElement('div');
  temp.appendChild(fragment);

  return {
    beforeHtml: sanitizeInlineHtml(el.innerHTML),
    afterHtml: sanitizeInlineHtml(temp.innerHTML),
    caretWasAtStart,
  };
}

function getBlockCaretOffset(el: HTMLElement): number | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!el.contains(range.startContainer)) return null;
  try {
    const prefix = range.cloneRange();
    prefix.selectNodeContents(el);
    prefix.setEnd(range.startContainer, range.startOffset);
    return prefix.toString().length;
  } catch {
    return null;
  }
}

function htmlTextLength(html: string): number {
  if (!html) return 0;
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]*>/g, '').length;
  }
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  return (doc.body.firstElementChild?.textContent ?? '').length;
}

function getBlockIdsForSelection(
  blocks: readonly EditorBlock[],
  blockEls: ReadonlyMap<string, HTMLDivElement>,
  fallbackId: string | null,
): string[] {
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
    const range = sel.getRangeAt(0);
    let startIdx = -1;
    let endIdx = -1;
    for (let i = 0; i < blocks.length; i += 1) {
      const b = blocks[i]!;
      const el = blockEls.get(b.id);
      if (!el) continue;
      if (startIdx === -1 && (el === range.startContainer || el.contains(range.startContainer))) {
        startIdx = i;
      }
      if (el === range.endContainer || el.contains(range.endContainer)) {
        endIdx = i;
      }
    }

    if (startIdx !== -1 && endIdx !== -1) {
      const lo = Math.min(startIdx, endIdx);
      const hi = Math.max(startIdx, endIdx);
      const ids: string[] = [];
      for (let i = lo; i <= hi; i += 1) {
        const b = blocks[i]!;
        if (b.type !== 'divider') ids.push(b.id);
      }
      if (ids.length > 0) return ids;
    }

    // Fallback for container-level multi-block selections (e.g. Select All)
    const intersected: string[] = [];
    for (const b of blocks) {
      if (b.type === 'divider') continue;
      const el = blockEls.get(b.id);
      if (!el) continue;
      try {
        if (range.intersectsNode(el)) {
          intersected.push(b.id);
        }
      } catch {
        // Ignore nodes outside range context
      }
    }
    if (intersected.length > 0) return intersected;
  }

  if (fallbackId) {
    const match = blocks.find((b) => b.id === fallbackId && b.type !== 'divider');
    if (match) return [match.id];
  }
  const last = [...blocks].reverse().find((b) => b.type !== 'divider');
  return last ? [last.id] : [];
}

function toggleRangeTag(
  boundary: HTMLElement,
  tagName: 'mark' | 'code',
  className?: string,
) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);

  let cur: Node | null = range.commonAncestorContainer;
  let existing: HTMLElement | null = null;
  while (cur && cur !== boundary) {
    if (
      cur.nodeType === Node.ELEMENT_NODE &&
      (cur as HTMLElement).tagName.toLowerCase() === tagName
    ) {
      existing = cur as HTMLElement;
      break;
    }
    cur = cur.parentNode;
  }

  if (existing) {
    const parent = existing.parentNode;
    const first = existing.firstChild;
    const last = existing.lastChild;
    while (existing.firstChild) {
      parent?.insertBefore(existing.firstChild, existing);
    }
    parent?.removeChild(existing);
    if (first && last) {
      const restored = document.createRange();
      restored.setStartBefore(first);
      restored.setEndAfter(last);
      selection.removeAllRanges();
      selection.addRange(restored);
    }
  } else {
    const wrapper = document.createElement(tagName);
    if (className) wrapper.className = className;
    try {
      range.surroundContents(wrapper);
    } catch {
      const fragment = range.extractContents();
      wrapper.appendChild(fragment);
      range.insertNode(wrapper);
    }
    // Keep wrapped text selected so users can chain Bold + Highlight + Underline cleanly!
    const restored = document.createRange();
    restored.selectNodeContents(wrapper);
    selection.removeAllRanges();
    selection.addRange(restored);
  }
}

export const NotionEditor = forwardRef<NotionEditorHandle, NotionEditorProps>(
  function NotionEditor(
    {
      sessionKey,
      initialMarkdown,
      initialBlockAnnotations,
      placeholder,
      arrangeMode = false,
      compactBottom = false,
      onChangeMarkdown,
      onBlockAnnotationsChange,
      onSelectionStateChange,
    },
    ref,
  ) {
    const [blocks, setBlocks] = useState<EditorBlock[]>(() =>
      attachBlockAnnotations(markdownToBlocks(initialMarkdown), initialBlockAnnotations),
    );
    const [activeId, setActiveId] = useState<string | null>(null);
    const [hasSelection, setHasSelection] = useState(false);
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);
    const [domSyncVersion, setDomSyncVersion] = useState(0);
    const [isFocused, setIsFocused] = useState(false);

    const [dragState, setDragState] = useState<{
      id: string;
      startY: number;
      offsetY: number;
      targetIndex: number;
    } | null>(null);

    const containerRef = useRef<HTMLDivElement | null>(null);
    const blockElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
    const rowElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
    const pendingFocusRef = useRef<{ id: string; mode: 'end' | 'offset'; offset?: number } | null>(null);
    const blocksRef = useRef<EditorBlock[]>(blocks);
    const sessionKeyRef = useRef(sessionKey);
    const undoStackRef = useRef<EditorBlock[][]>([]);
    const redoStackRef = useRef<EditorBlock[][]>([]);
    const lastTypingUndoAtRef = useRef<number>(0);
    const isComposingRef = useRef(false);
    const emitTimerRef = useRef<number | null>(null);
    const emitDirtyRef = useRef(false);
    const onChangeMarkdownRef = useRef(onChangeMarkdown);
    const onBlockAnnotationsChangeRef = useRef(onBlockAnnotationsChange);
    const onSelectionStateChangeRef = useRef(onSelectionStateChange);
    const lastEmittedSelectionRef = useRef<EditorSelectionState | null>(null);
    const dragRef = useRef<{
      id: string;
      startY: number;
      originIndex: number;
      targetIndex: number;
    } | null>(null);

    // blocksRef is the live single source of truth; do NOT overwrite it from
    // potentially stale React state during renders!
    onChangeMarkdownRef.current = onChangeMarkdown;
    onBlockAnnotationsChangeRef.current = onBlockAnnotationsChange;
    onSelectionStateChangeRef.current = onSelectionStateChange;

    const notifyAnnotations = useCallback((nextBlocks: readonly EditorBlock[]) => {
      onBlockAnnotationsChangeRef.current?.(extractBlockAnnotations(nextBlocks));
    }, []);

    const emitMarkdownNow = useCallback(() => {
      if (emitTimerRef.current !== null) {
        window.clearTimeout(emitTimerRef.current);
        emitTimerRef.current = null;
      }
      if (!emitDirtyRef.current) return;
      emitDirtyRef.current = false;
      onChangeMarkdownRef.current(blocksToMarkdown(blocksRef.current));
    }, []);

    const scheduleMarkdownEmit = useCallback(() => {
      emitDirtyRef.current = true;
      if (emitTimerRef.current !== null) {
        window.clearTimeout(emitTimerRef.current);
      }
      emitTimerRef.current = window.setTimeout(() => {
        emitTimerRef.current = null;
        if (!emitDirtyRef.current) return;
        emitDirtyRef.current = false;
        onChangeMarkdownRef.current(blocksToMarkdown(blocksRef.current));
      }, 120);
    }, []);

    useEffect(() => {
      return () => {
        if (emitTimerRef.current !== null) {
          window.clearTimeout(emitTimerRef.current);
          emitTimerRef.current = null;
        }
      };
    }, []);

    // Emit live selection + block state ONLY when values actually change
    useEffect(() => {
      let computedType: BlockType | 'mixed' = 'p';
      if (hasSelection) {
        const ids = getBlockIdsForSelection(
          blocksRef.current,
          blockElsRef.current,
          activeId,
        );
        const selectedBlocks = blocksRef.current.filter(
          (b) => ids.includes(b.id) && b.type !== 'divider',
        );
        if (selectedBlocks.length > 0) {
          const firstType = selectedBlocks[0]!.type;
          computedType = selectedBlocks.every((b) => b.type === firstType)
            ? firstType
            : 'mixed';
        }
      } else {
        const activeBlock = blocksRef.current.find((b) => b.id === activeId);
        computedType = activeBlock?.type ?? 'p';
      }

      const nextState: EditorSelectionState = {
        hasSelection,
        activeBlockType: computedType,
        canUndo,
        canRedo,
        isFocused,
      };
      const prev = lastEmittedSelectionRef.current;
      if (
        prev &&
        prev.hasSelection === nextState.hasSelection &&
        prev.activeBlockType === nextState.activeBlockType &&
        prev.canUndo === nextState.canUndo &&
        prev.canRedo === nextState.canRedo &&
        prev.isFocused === nextState.isFocused
      ) {
        return;
      }
      lastEmittedSelectionRef.current = nextState;
      onSelectionStateChangeRef.current?.(nextState);
    }, [hasSelection, activeId, blocks, canUndo, canRedo, isFocused]);

    // Track real-time text selection inside this editor (rAF-throttled)
    useEffect(() => {
      let rafId: number | null = null;
      const checkSelection = () => {
        rafId = null;
        const container = containerRef.current;
        const sel = window.getSelection();
        if (!container || !sel || sel.rangeCount === 0 || sel.isCollapsed) {
          setHasSelection((prev) => (prev ? false : prev));
          return;
        }
        const range = sel.getRangeAt(0);
        const inside =
          Boolean(sel.anchorNode && container.contains(sel.anchorNode)) ||
          Boolean(sel.focusNode && container.contains(sel.focusNode)) ||
          container.contains(range.startContainer) ||
          container.contains(range.endContainer);
        const next = inside && sel.toString().trim().length > 0;
        setHasSelection((prev) => (prev === next ? prev : next));
      };
      const scheduleCheck = () => {
        if (rafId !== null) return;
        rafId = window.requestAnimationFrame(checkSelection);
      };
      document.addEventListener('selectionchange', scheduleCheck);
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        document.removeEventListener('selectionchange', scheduleCheck);
      };
    }, []);

    useEffect(() => {
      if (sessionKeyRef.current !== sessionKey) {
        sessionKeyRef.current = sessionKey;
        if (emitTimerRef.current !== null) {
          window.clearTimeout(emitTimerRef.current);
          emitTimerRef.current = null;
        }
        emitDirtyRef.current = false;
        const next = attachBlockAnnotations(
          markdownToBlocks(initialMarkdown),
          initialBlockAnnotations,
        );
        blocksRef.current = next;
        undoStackRef.current = [];
        redoStackRef.current = [];
        lastTypingUndoAtRef.current = 0;
        setCanUndo(false);
        setCanRedo(false);
        setDomSyncVersion((v) => v + 1);
        setBlocks(next);
        setActiveId(next[0]?.id ?? null);
        setHasSelection(false);
      }
    }, [sessionKey, initialMarkdown, initialBlockAnnotations]);

    useEffect(() => {
      const pending = pendingFocusRef.current;
      if (!pending) return;
      pendingFocusRef.current = null;
      requestAnimationFrame(() => {
        const el = blockElsRef.current.get(pending.id);
        if (pending.mode === 'offset') {
          focusElAtOffset(el, pending.offset ?? 0);
        } else {
          focusElAtEnd(el);
        }
      });
    }, [blocks]);

    const registerEl = useCallback((id: string, el: HTMLDivElement | null) => {
      if (el) blockElsRef.current.set(id, el);
      else blockElsRef.current.delete(id);
    }, []);

    const registerRowEl = useCallback((id: string, el: HTMLDivElement | null) => {
      if (el) rowElsRef.current.set(id, el);
      else rowElsRef.current.delete(id);
    }, []);

    const cloneBlocks = (snapshot: readonly EditorBlock[]): EditorBlock[] =>
      snapshot.map((b) => ({
        ...b,
        strokes: b.strokes?.map((s) => ({ ...s, points: [...s.points] })),
      }));

    const pushUndoSnapshot = useCallback((snapshot: EditorBlock[], coalesce = false) => {
      const now = Date.now();
      if (coalesce && now - lastTypingUndoAtRef.current < 650 && undoStackRef.current.length > 0) {
        return;
      }
      lastTypingUndoAtRef.current = coalesce ? now : 0;
      const nextStack = undoStackRef.current.slice(-24);
      nextStack.push(cloneBlocks(snapshot));
      undoStackRef.current = nextStack;
      redoStackRef.current = [];
      setCanUndo((prev) => (prev ? prev : true));
      setCanRedo((prev) => (prev ? false : prev));
    }, []);

    const commitBlocks = useCallback(
      (next: EditorBlock[], recordUndo = true, syncDom = false) => {
        if (recordUndo) {
          pushUndoSnapshot(blocksRef.current, false);
        }
        if (emitTimerRef.current !== null) {
          window.clearTimeout(emitTimerRef.current);
          emitTimerRef.current = null;
        }
        emitDirtyRef.current = false;
        const safe = next.length > 0 ? next : [createEmptyBlock('p')];
        blocksRef.current = safe;
        if (syncDom) {
          setDomSyncVersion((v) => v + 1);
        }
        setBlocks(safe);
        onChangeMarkdownRef.current(blocksToMarkdown(safe));
        notifyAnnotations(safe);
      },
      [pushUndoSnapshot, notifyAnnotations],
    );

    const handleUndo = useCallback(() => {
      const stack = undoStackRef.current;
      if (stack.length === 0) return;
      const previous = stack[stack.length - 1]!;
      undoStackRef.current = stack.slice(0, -1);
      redoStackRef.current = [...redoStackRef.current.slice(-24), cloneBlocks(blocksRef.current)];
      lastTypingUndoAtRef.current = 0;
      setCanUndo(undoStackRef.current.length > 0);
      setCanRedo(true);
      if (emitTimerRef.current !== null) {
        window.clearTimeout(emitTimerRef.current);
        emitTimerRef.current = null;
      }
      emitDirtyRef.current = false;
      blocksRef.current = previous;
      const focusTarget =
        (activeId && previous.find((b) => b.id === activeId && b.type !== 'divider')) ||
        previous.find((b) => b.type !== 'divider');
      if (focusTarget) {
        setActiveId(focusTarget.id);
        pendingFocusRef.current = { id: focusTarget.id, mode: 'end' };
      }
      setDomSyncVersion((v) => v + 1);
      setBlocks(previous);
      onChangeMarkdownRef.current(blocksToMarkdown(previous));
      notifyAnnotations(previous);
    }, [activeId, notifyAnnotations]);

    const handleRedo = useCallback(() => {
      const stack = redoStackRef.current;
      if (stack.length === 0) return;
      const next = stack[stack.length - 1]!;
      redoStackRef.current = stack.slice(0, -1);
      undoStackRef.current = [...undoStackRef.current.slice(-24), cloneBlocks(blocksRef.current)];
      lastTypingUndoAtRef.current = 0;
      setCanUndo(true);
      setCanRedo(redoStackRef.current.length > 0);
      if (emitTimerRef.current !== null) {
        window.clearTimeout(emitTimerRef.current);
        emitTimerRef.current = null;
      }
      emitDirtyRef.current = false;
      blocksRef.current = next;
      const focusTarget =
        (activeId && next.find((b) => b.id === activeId && b.type !== 'divider')) ||
        next.find((b) => b.type !== 'divider');
      if (focusTarget) {
        setActiveId(focusTarget.id);
        pendingFocusRef.current = { id: focusTarget.id, mode: 'end' };
      }
      setDomSyncVersion((v) => v + 1);
      setBlocks(next);
      onChangeMarkdownRef.current(blocksToMarkdown(next));
      notifyAnnotations(next);
    }, [activeId, notifyAnnotations]);

    const handleBlockFocus = useCallback((id: string) => {
      setActiveId((prev) => (prev === id ? prev : id));
      setIsFocused((prev) => (prev ? prev : true));
    }, []);

    // Hold-and-slide drag reorder listeners
    useEffect(() => {
      if (!dragState) return;

      const handleMove = (event: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag) return;
        const offsetY = event.clientY - drag.startY;
        const currentBlocks = blocksRef.current;
        let targetIndex = drag.originIndex;

        for (let i = 0; i < currentBlocks.length; i += 1) {
          const b = currentBlocks[i]!;
          const rowEl = rowElsRef.current.get(b.id);
          if (!rowEl) continue;
          const rect = rowEl.getBoundingClientRect();
          if (event.clientY > rect.top + rect.height / 2) {
            targetIndex = i;
          }
        }
        const firstEl = currentBlocks[0] ? rowElsRef.current.get(currentBlocks[0].id) : null;
        if (firstEl) {
          const rect = firstEl.getBoundingClientRect();
          if (event.clientY < rect.top + rect.height / 2) {
            targetIndex = 0;
          }
        }

        drag.targetIndex = targetIndex;
        setDragState({
          id: drag.id,
          startY: drag.startY,
          offsetY,
          targetIndex,
        });
      };

      const handleUp = () => {
        const drag = dragRef.current;
        dragRef.current = null;
        setDragState(null);
        if (!drag || drag.originIndex === drag.targetIndex) return;

        const current = [...blocksRef.current];
        const [moved] = current.splice(drag.originIndex, 1);
        if (!moved) return;
        current.splice(drag.targetIndex, 0, moved);
        commitBlocks(current);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
      return () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
      };
    }, [dragState !== null, commitBlocks]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleDragHandlePointerDown = useCallback(
      (id: string, event: React.PointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        const originIndex = blocksRef.current.findIndex((b) => b.id === id);
        if (originIndex === -1) return;
        dragRef.current = {
          id,
          startY: event.clientY,
          originIndex,
          targetIndex: originIndex,
        };
        setDragState({
          id,
          startY: event.clientY,
          offsetY: 0,
          targetIndex: originIndex,
        });
      },
      [],
    );

    const handleBlockInput = useCallback(
      (id: string, el: HTMLDivElement, fromCompositionEnd = false) => {
        if (isComposingRef.current && !fromCompositionEnd) return;
        const current = blocksRef.current;
        const idx = current.findIndex((b) => b.id === id);
        if (idx === -1) return;
        const block = current[idx]!;

        const normalizedText = (el.textContent ?? '').replace(/\u00a0/g, ' ');
        if (block.type === 'p' || block.type === 'bullet') {
          const caretOffset = getBlockCaretOffset(el);
          const shortcut = detectBlockShortcut(normalizedText, caretOffset ?? undefined);
          const allowed =
            shortcut &&
            (block.type === 'p' || (block.type === 'bullet' && shortcut.type === 'todo'));
          if (shortcut && allowed) {
            if (shortcut.type === 'divider') {
              const divider = createEmptyBlock('divider');
              const after = createEmptyBlock('p');
              const next = [...current];
              next.splice(idx, 1, divider, after);
              pendingFocusRef.current = { id: after.id, mode: 'end' };
              setActiveId(after.id);
              commitBlocks(next);
              return;
            }
            const remainingHtml = removeLeadingCharsPreservingFormat(
              el,
              shortcut.prefixLength,
            );
            const converted: EditorBlock = {
              ...block,
              type: shortcut.type,
              checked: shortcut.type === 'todo' ? false : undefined,
              html: remainingHtml,
            };
            const next = [...current];
            next[idx] = converted;
            // Same contentEditable DOM node stays mounted — restore caret immediately
            // so fast typing right after "[] " never gets pulled back to 0 by rAF.
            focusElAtOffset(el, 0);
            pendingFocusRef.current = null;
            commitBlocks(next, true, true);
            return;
          }
        }

        const wasEmpty = isHtmlEmpty(block.html);
        const cleanHtml = sanitizeInlineHtml(el.innerHTML);
        const nowEmpty = isHtmlEmpty(cleanHtml);
        const hadStrokes = Boolean(block.strokes && block.strokes.length > 0);
        pushUndoSnapshot(current, true);
        const next = [...current];
        // When a line's text is deleted/emptied, automatically remove its circle/highlight strokes!
        next[idx] = {
          ...block,
          html: cleanHtml,
          strokes: nowEmpty ? undefined : block.strokes,
        };
        blocksRef.current = next;

        if (wasEmpty !== nowEmpty || (nowEmpty && hadStrokes)) {
          setBlocks(next);
          if (nowEmpty && hadStrokes) {
            notifyAnnotations(next);
          }
        }
        scheduleMarkdownEmit();
      },
      [commitBlocks, pushUndoSnapshot, scheduleMarkdownEmit, notifyAnnotations],
    );

    const handleCompositionStart = useCallback(() => {
      isComposingRef.current = true;
    }, []);

    const handleCompositionEnd = useCallback(
      (id: string, el: HTMLDivElement) => {
        isComposingRef.current = false;
        handleBlockInput(id, el, true);
      },
      [handleBlockInput],
    );

    const handlePaste = useCallback(
      (id: string, event: React.ClipboardEvent<HTMLDivElement>) => {
        const text = event.clipboardData.getData('text/plain');
        if (!text.includes('\n')) return;
        event.preventDefault();
        const pastedBlocks = markdownToBlocks(text);
        const current = blocksRef.current;
        const idx = current.findIndex((b) => b.id === id);
        if (idx === -1) return;

        const currentPlain = (current[idx]?.html ?? '').replace(/<[^>]*>/g, '').trim();
        const next = [...current];
        if (currentPlain.length === 0) {
          next.splice(idx, 1, ...pastedBlocks);
        } else {
          next.splice(idx + 1, 0, ...pastedBlocks);
        }
        const lastPasted = pastedBlocks[pastedBlocks.length - 1];
        if (lastPasted && lastPasted.type !== 'divider') {
          pendingFocusRef.current = { id: lastPasted.id, mode: 'end' };
          setActiveId(lastPasted.id);
        }
        commitBlocks(next);
      },
      [commitBlocks],
    );

    const handleBlockKeyDown = useCallback(
      (id: string, event: React.KeyboardEvent<HTMLDivElement>) => {
        const current = blocksRef.current;
        const idx = current.findIndex((b) => b.id === id);
        if (idx === -1) return;
        const block = current[idx]!;
        const plain = event.currentTarget.textContent ?? '';

        if (event.key === 'Tab') {
          event.preventDefault();
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
          event.preventDefault();
          if (event.shiftKey) {
            handleRedo();
          } else {
            handleUndo();
          }
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
          event.preventDefault();
          handleRedo();
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
          event.preventDefault();
          document.execCommand('bold');
          handleBlockInput(id, event.currentTarget);
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'i') {
          event.preventDefault();
          document.execCommand('italic');
          handleBlockInput(id, event.currentTarget);
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'u') {
          event.preventDefault();
          document.execCommand('underline');
          handleBlockInput(id, event.currentTarget);
          return;
        }

        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          // Exit empty checklist/bullet/quote back to a plain paragraph
          if (
            (block.type === 'todo' || block.type === 'bullet' || block.type === 'quote') &&
            plain.trim().length === 0
          ) {
            const next = [...current];
            next[idx] = { ...block, type: 'p', checked: undefined, html: '' };
            pendingFocusRef.current = { id: block.id, mode: 'end' };
            commitBlocks(next);
            return;
          }

          const nextType: BlockType =
            block.type === 'todo' || block.type === 'bullet' || block.type === 'quote'
              ? block.type
              : 'p';

          const split = splitBlockAtCaret(event.currentTarget);
          if (split) {
            // At start of non-empty line: push current block down and leave empty line above
            if (split.caretWasAtStart && !isHtmlEmpty(split.afterHtml)) {
              const blankAbove = createEmptyBlock(nextType);
              const updatedCurrent: EditorBlock = {
                ...block,
                html: split.afterHtml,
              };
              const next = [...current];
              next.splice(idx, 1, blankAbove, updatedCurrent);
              pendingFocusRef.current = { id: updatedCurrent.id, mode: 'offset', offset: 0 };
              setActiveId(updatedCurrent.id);
              commitBlocks(next, true, true);
              return;
            }

            // Middle or end of line: split cleanly at the caret!
            const updatedCurrent: EditorBlock = {
              ...block,
              html: split.beforeHtml,
              strokes: isHtmlEmpty(split.beforeHtml) ? undefined : block.strokes,
            };
            const newBlock: EditorBlock = {
              ...createEmptyBlock(nextType),
              html: split.afterHtml,
            };
            const next = [...current];
            next.splice(idx, 1, updatedCurrent, newBlock);
            pendingFocusRef.current = { id: newBlock.id, mode: 'offset', offset: 0 };
            setActiveId(newBlock.id);
            commitBlocks(next, true, true);
            return;
          }

          const newBlock = createEmptyBlock(nextType);
          const next = [...current];
          next.splice(idx + 1, 0, newBlock);
          pendingFocusRef.current = { id: newBlock.id, mode: 'offset', offset: 0 };
          setActiveId(newBlock.id);
          commitBlocks(next);
          return;
        }

        if (event.key === 'Backspace' || event.key === 'Delete') {
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
            const selectedIds = getBlockIdsForSelection(
              current,
              blockElsRef.current,
              activeId,
            );
            if (selectedIds.length > 1) {
              event.preventDefault();
              const range = sel.getRangeAt(0);
              const firstId = selectedIds[0]!;
              const lastId = selectedIds[selectedIds.length - 1]!;
              const firstIdx = current.findIndex((b) => b.id === firstId);
              const lastIdx = current.findIndex((b) => b.id === lastId);
              if (firstIdx !== -1 && lastIdx !== -1) {
                const lo = Math.min(firstIdx, lastIdx);
                const hi = Math.max(firstIdx, lastIdx);
                const firstBlock = current[lo]!;
                const lastBlock = current[hi]!;
                const firstEl = blockElsRef.current.get(firstBlock.id);
                const lastEl = blockElsRef.current.get(lastBlock.id);

                let prefixHtml = '';
                let suffixHtml = '';
                if (firstEl) {
                  try {
                    const preRange = document.createRange();
                    preRange.selectNodeContents(firstEl);
                    const startInFirst = firstEl.contains(range.startContainer)
                      ? { node: range.startContainer, offset: range.startOffset }
                      : null;
                    if (startInFirst) {
                      preRange.setEnd(startInFirst.node, startInFirst.offset);
                      const tmp = document.createElement('div');
                      tmp.appendChild(preRange.cloneContents());
                      prefixHtml = sanitizeInlineHtml(tmp.innerHTML);
                    }
                  } catch {
                    prefixHtml = '';
                  }
                }
                if (lastEl) {
                  try {
                    const sufRange = document.createRange();
                    sufRange.selectNodeContents(lastEl);
                    const endInLast = lastEl.contains(range.endContainer)
                      ? { node: range.endContainer, offset: range.endOffset }
                      : null;
                    if (endInLast) {
                      sufRange.setStart(endInLast.node, endInLast.offset);
                      const tmp = document.createElement('div');
                      tmp.appendChild(sufRange.cloneContents());
                      suffixHtml = sanitizeInlineHtml(tmp.innerHTML);
                    }
                  } catch {
                    suffixHtml = '';
                  }
                }

                const joinedHtml = `${prefixHtml}${suffixHtml}`;
                const joinOffset = htmlTextLength(prefixHtml);
                const merged: EditorBlock = {
                  ...firstBlock,
                  html: joinedHtml,
                  strokes: isHtmlEmpty(joinedHtml) ? undefined : firstBlock.strokes,
                };
                const next = [...current];
                next.splice(lo, hi - lo + 1, merged);
                pendingFocusRef.current = {
                  id: merged.id,
                  mode: 'offset',
                  offset: joinOffset,
                };
                setActiveId(merged.id);
                commitBlocks(next, true, true);
                return;
              }
            }
          }
        }

        if (event.key === 'Backspace') {
          const caretOffset = getBlockCaretOffset(event.currentTarget);
          const atStart = plain.length === 0 || caretOffset === 0;
          if (atStart) {
            if (block.type !== 'p') {
              event.preventDefault();
              const next = [...current];
              next[idx] = { ...block, type: 'p', checked: undefined };
              pendingFocusRef.current = { id: block.id, mode: 'offset', offset: 0 };
              commitBlocks(next);
              return;
            }
            if (idx > 0) {
              event.preventDefault();
              const prevBlock = current[idx - 1]!;
              if (prevBlock.type === 'divider') {
                const next = current.filter((b) => b.id !== prevBlock.id);
                pendingFocusRef.current = { id: block.id, mode: 'offset', offset: 0 };
                commitBlocks(next);
                return;
              }
              const joinOffset = htmlTextLength(prevBlock.html);
              const mergedStrokes = [
                ...(prevBlock.strokes ?? []),
                ...(block.strokes ?? []),
              ];
              const merged: EditorBlock = {
                ...prevBlock,
                html: `${prevBlock.html}${block.html}`,
                strokes: mergedStrokes.length > 0 ? mergedStrokes : undefined,
              };
              const next = [...current];
              next.splice(idx - 1, 2, merged);
              pendingFocusRef.current = {
                id: merged.id,
                mode: 'offset',
                offset: joinOffset,
              };
              setActiveId(merged.id);
              commitBlocks(next, true, true);
              return;
            }
          }
          return;
        }

        if (event.key === 'Delete' && idx < current.length - 1) {
          const caretOffset = getBlockCaretOffset(event.currentTarget);
          if (caretOffset !== null && caretOffset >= plain.length) {
            event.preventDefault();
            const nextBlock = current[idx + 1]!;
            if (nextBlock.type === 'divider') {
              const next = current.filter((b) => b.id !== nextBlock.id);
              pendingFocusRef.current = { id: block.id, mode: 'offset', offset: caretOffset };
              commitBlocks(next);
              return;
            }
            const mergedStrokes = [
              ...(block.strokes ?? []),
              ...(nextBlock.strokes ?? []),
            ];
            const merged: EditorBlock = {
              ...block,
              html: `${block.html}${nextBlock.html}`,
              strokes: mergedStrokes.length > 0 ? mergedStrokes : undefined,
            };
            const next = [...current];
            next.splice(idx, 2, merged);
            pendingFocusRef.current = {
              id: merged.id,
              mode: 'offset',
              offset: caretOffset,
            };
            commitBlocks(next, true, true);
            return;
          }
        }

        if (event.key === 'ArrowUp' && idx > 0) {
          const caretOffset = getBlockCaretOffset(event.currentTarget);
          if (caretOffset === 0) {
            const prev = current[idx - 1];
            const targetPrev =
              prev?.type === 'divider' ? current[idx - 2] : prev;
            if (targetPrev && targetPrev.type !== 'divider') {
              event.preventDefault();
              focusElAtEnd(blockElsRef.current.get(targetPrev.id));
            }
          }
        }

        if (event.key === 'ArrowDown' && idx < current.length - 1) {
          const caretOffset = getBlockCaretOffset(event.currentTarget);
          if (caretOffset !== null && caretOffset >= plain.length) {
            const nextB = current[idx + 1];
            const targetNext =
              nextB?.type === 'divider' ? current[idx + 2] : nextB;
            if (targetNext && targetNext.type !== 'divider') {
              event.preventDefault();
              focusElAtOffset(blockElsRef.current.get(targetNext.id), 0);
            }
          }
        }
      },
      [commitBlocks, handleBlockInput, handleUndo, handleRedo],
    );

    const toggleBlockType = useCallback(
      (targetType: BlockType) => {
        const current = blocksRef.current;
        const sel = window.getSelection();
        const hasExpandedSelection = Boolean(sel && sel.rangeCount > 0 && !sel.isCollapsed);
        const selectedIds = getBlockIdsForSelection(
          current,
          blockElsRef.current,
          activeId,
        );
        if (selectedIds.length === 0) return;

        const targetSet = new Set(selectedIds);
        const targetedBlocks = current.filter(
          (b) => targetSet.has(b.id) && b.type !== 'divider',
        );
        if (targetedBlocks.length === 0) return;

        // If EVERY selected block already has targetType, toggle all back to body ('p').
        const allMatch = targetedBlocks.every((b) => b.type === targetType);
        const nextType: BlockType =
          targetType === 'p' ? 'p' : allMatch ? 'p' : targetType;

        const next = current.map((b) => {
          if (!targetSet.has(b.id) || b.type === 'divider') return b;
          return {
            ...b,
            type: nextType,
            checked: nextType === 'todo' ? Boolean(b.checked) : undefined,
          };
        });

        // Only reposition caret when no expanded text selection is active, so
        // mid-text edits and multi-line selections never jump unexpectedly.
        if (!hasExpandedSelection && targetedBlocks.length === 1) {
          const onlyBlock = targetedBlocks[0]!;
          const onlyEl = blockElsRef.current.get(onlyBlock.id);
          const caret = onlyEl ? getBlockCaretOffset(onlyEl) : null;
          pendingFocusRef.current =
            caret !== null
              ? { id: onlyBlock.id, mode: 'offset', offset: caret }
              : { id: onlyBlock.id, mode: 'end' };
        } else {
          pendingFocusRef.current = null;
        }

        commitBlocks(next);
      },
      [activeId, commitBlocks],
    );

    const insertDividerBlock = useCallback(() => {
      const current = blocksRef.current;
      const targetId = activeId ?? current[current.length - 1]?.id;
      const idx = Math.max(
        0,
        current.findIndex((b) => b.id === targetId),
      );
      const divider = createEmptyBlock('divider');
      const after = createEmptyBlock('p');
      const next = [...current];
      next.splice(idx + 1, 0, divider, after);
      pendingFocusRef.current = { id: after.id, mode: 'end' };
      setActiveId(after.id);
      commitBlocks(next);
    }, [activeId, commitBlocks]);

    const resolveTargetBlock = useCallback((): { id: string; el: HTMLDivElement } | null => {
      const sel = window.getSelection();
      const anchor = sel?.anchorNode ?? null;
      if (anchor) {
        for (const [id, el] of blockElsRef.current.entries()) {
          if (el.contains(anchor)) {
            return { id, el };
          }
        }
      }
      const fallbackId = activeId ?? blocksRef.current[0]?.id;
      const fallbackEl = fallbackId ? blockElsRef.current.get(fallbackId) : null;
      return fallbackId && fallbackEl ? { id: fallbackId, el: fallbackEl } : null;
    }, [activeId]);

    const applyInlineCommand = useCallback(
      (cmd: InlineFormatCmd) => {
        const selection = window.getSelection();
        const selectedIds =
          selection && selection.rangeCount > 0 && !selection.isCollapsed
            ? getBlockIdsForSelection(blocksRef.current, blockElsRef.current, activeId)
            : [];
        const isMultiBlock = selectedIds.length > 1;

        if ((cmd === 'highlight' || cmd === 'code') && isMultiBlock) {
          // Wrap/unwrap each selected block cleanly using DOM parsing so
          // "<mark>a</mark> and <mark>b</mark>" is never broken by a greedy regex.
          const tag = cmd === 'highlight' ? 'mark' : 'code';
          const cls = cmd === 'highlight' ? 'mark-highlight' : 'inline-code';
          const targetSet = new Set(selectedIds);
          const allWrapped = blocksRef.current
            .filter((b) => targetSet.has(b.id) && b.type !== 'divider' && !isHtmlEmpty(b.html))
            .every((b) => isWholeHtmlWrappedInTag(b.html, tag) !== null);
          const next = blocksRef.current.map((b) => {
            if (!targetSet.has(b.id) || b.type === 'divider' || isHtmlEmpty(b.html)) {
              return b;
            }
            const unwrapped = isWholeHtmlWrappedInTag(b.html, tag);
            if (allWrapped && unwrapped !== null) {
              return { ...b, html: unwrapped };
            }
            if (unwrapped !== null) {
              return b;
            }
            const stripped = b.html
              .replace(new RegExp(`<${tag}\\b[^>]*>`, 'gi'), '')
              .replace(new RegExp(`</${tag}>`, 'gi'), '');
            return { ...b, html: `<${tag} class="${cls}">${stripped}</${tag}>` };
          });
          commitBlocks(next, true, true);
          return;
        }

        const target = resolveTargetBlock();
        if (!target) return;
        const { id: targetId, el } = target;

        if (document.activeElement !== el) {
          el.focus();
        }
        if (cmd === 'highlight') {
          toggleRangeTag(el, 'mark', 'mark-highlight');
        } else if (cmd === 'code') {
          toggleRangeTag(el, 'code', 'inline-code');
        } else if (cmd === 'strike') {
          document.execCommand('strikeThrough');
        } else {
          document.execCommand(cmd);
        }

        if (isMultiBlock) {
          // After multi-block execCommand, sync ALL selected blocks into React state
          // so blocks 2..N are never silently dropped on save!
          const targetSet = new Set(selectedIds);
          const next = blocksRef.current.map((b) => {
            if (!targetSet.has(b.id) || b.type === 'divider') return b;
            const bEl = blockElsRef.current.get(b.id);
            if (!bEl) return b;
            const cleanHtml = sanitizeInlineHtml(bEl.innerHTML);
            return {
              ...b,
              html: cleanHtml,
              strokes: isHtmlEmpty(cleanHtml) ? undefined : b.strokes,
            };
          });
          commitBlocks(next);
          return;
        }

        handleBlockInput(targetId, el);
      },
      [activeId, commitBlocks, resolveTargetBlock, handleBlockInput],
    );

    const applyTextColor = useCallback(
      (color: CozyInkColor | null) => {
        const selection = window.getSelection();
        const selectedIds =
          selection && selection.rangeCount > 0 && !selection.isCollapsed
            ? getBlockIdsForSelection(blocksRef.current, blockElsRef.current, activeId)
            : [];

        // Cross-block color application: update each block cleanly without
        // calling range.extractContents() across separate contentEditable nodes.
        if (selectedIds.length > 1) {
          const targetSet = new Set(selectedIds);
          const next = blocksRef.current.map((b) => {
            if (!targetSet.has(b.id) || b.type === 'divider' || isHtmlEmpty(b.html)) {
              return b;
            }
            const stripped = b.html.replace(
              /<span[^>]*data-ink="[^"]*"[^>]*>([\s\S]*?)<\/span>/gi,
              '$1',
            );
            return {
              ...b,
              html: color
                ? `<span data-ink="${color}" class="ink-${color}">${stripped}</span>`
                : stripped,
            };
          });
          commitBlocks(next, true, true);
          return;
        }

        const target = resolveTargetBlock();
        if (!target) return;
        const { id: targetId, el } = target;

        if (document.activeElement !== el) {
          el.focus();
        }
        const hasRange =
          selection &&
          selection.rangeCount > 0 &&
          !selection.isCollapsed &&
          el.contains(selection.anchorNode);

        if (hasRange && selection) {
          const range = selection.getRangeAt(0);
          let cur: Node | null = range.commonAncestorContainer;
          let existing: HTMLElement | null = null;
          while (cur && cur !== el) {
            if (
              cur.nodeType === Node.ELEMENT_NODE &&
              (cur as HTMLElement).tagName.toLowerCase() === 'span' &&
              (cur as HTMLElement).hasAttribute('data-ink')
            ) {
              existing = cur as HTMLElement;
              break;
            }
            cur = cur.parentNode;
          }

          if (existing && (color === null || existing.getAttribute('data-ink') === color)) {
            const parent = existing.parentNode;
            while (existing.firstChild) {
              parent?.insertBefore(existing.firstChild, existing);
            }
            parent?.removeChild(existing);
          } else if (color) {
            const wrapper = document.createElement('span');
            wrapper.setAttribute('data-ink', color);
            wrapper.className = `ink-${color}`;
            try {
              range.surroundContents(wrapper);
            } catch {
              wrapper.appendChild(range.extractContents());
              range.insertNode(wrapper);
            }
          }
          selection.removeAllRanges();
        } else {
          // No selection → apply cozy color cleanly across the whole active block
          const stripped = el.innerHTML.replace(
            /<span[^>]*data-ink="[^"]*"[^>]*>([\s\S]*?)<\/span>/gi,
            '$1',
          );
          if (color && !isHtmlEmpty(stripped)) {
            el.innerHTML = `<span data-ink="${color}" class="ink-${color}">${stripped}</span>`;
          } else {
            el.innerHTML = stripped;
          }
        }
        handleBlockInput(targetId, el);
      },
      [activeId, commitBlocks, resolveTargetBlock, handleBlockInput],
    );

    const focusLastBlock = useCallback(() => {
      const current = blocksRef.current;
      const candidate =
        (activeId && current.find((b) => b.id === activeId && b.type !== 'divider')) ||
        [...current].reverse().find((b) => b.type !== 'divider');
      if (candidate) {
        setActiveId(candidate.id);
        setIsFocused(true);
        focusElAtEnd(blockElsRef.current.get(candidate.id));
      }
    }, [activeId]);

    const blurEditor = useCallback(() => {
      emitMarkdownNow();
      const active = document.activeElement as HTMLElement | null;
      if (active && containerRef.current?.contains(active)) {
        active.blur();
      }
      window.getSelection()?.removeAllRanges();
      setHasSelection(false);
      setIsFocused(false);
    }, [emitMarkdownNow]);

    const hitTestBlockAt = useCallback((clientX: number, clientY: number): BlockHitTarget | null => {
      let closest: { blockId: string; rect: DOMRect; dist: number } | null = null;
      for (const block of blocksRef.current) {
        if (block.type === 'divider') continue;
        if (isHtmlEmpty(block.html)) continue;
        const el = blockElsRef.current.get(block.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const withinX = clientX >= rect.left - 16 && clientX <= rect.right + 16;
        const withinY = clientY >= rect.top - 10 && clientY <= rect.bottom + 10;
        if (withinX && withinY) {
          return { blockId: block.id, rect };
        }
        const dy = clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
        if (dy <= 32 && (!closest || dy < closest.dist)) {
          closest = { blockId: block.id, rect, dist: dy };
        }
      }
      return closest ? { blockId: closest.blockId, rect: closest.rect } : null;
    }, []);

    const getBlockAnnotations = useCallback(
      () => extractBlockAnnotations(blocksRef.current),
      [],
    );

    const addStrokeToBlock = useCallback(
      (blockId: string, stroke: BlockInkStroke) => {
        const current = blocksRef.current;
        const idx = current.findIndex((b) => b.id === blockId);
        if (idx === -1) return;
        const block = current[idx]!;
        if (block.type === 'divider' || isHtmlEmpty(block.html)) return;
        pushUndoSnapshot(current, false);
        const next = [...current];
        next[idx] = {
          ...block,
          strokes: [...(block.strokes ?? []), stroke],
        };
        blocksRef.current = next;
        setBlocks(next);
        notifyAnnotations(next);
      },
      [pushUndoSnapshot, notifyAnnotations],
    );

    const eraseStrokesAt = useCallback(
      (
        blockId: string,
        normX: number,
        normY: number,
        boxWidth: number,
        boxHeight: number,
        radiusPx = 20,
      ): boolean => {
        const current = blocksRef.current;
        const idx = current.findIndex((b) => b.id === blockId);
        if (idx === -1) return false;
        const block = current[idx]!;
        if (!block.strokes || block.strokes.length === 0) return false;
        const kept = block.strokes.filter(
          (stroke) => !isPointNearStroke(stroke, normX, normY, boxWidth, boxHeight, radiusPx),
        );
        if (kept.length === block.strokes.length) return false;
        pushUndoSnapshot(current, false);
        const next = [...current];
        next[idx] = { ...block, strokes: kept.length > 0 ? kept : undefined };
        blocksRef.current = next;
        setBlocks(next);
        notifyAnnotations(next);
        return true;
      },
      [pushUndoSnapshot, notifyAnnotations],
    );

    const eraseStrokesNearPoint = useCallback(
      (clientX: number, clientY: number, radiusPx = 28): boolean => {
        const current = blocksRef.current;
        let erasedAny = false;
        const next = current.map((block) => {
          if (block.type === 'divider' || !block.strokes || block.strokes.length === 0) {
            return block;
          }
          const el = blockElsRef.current.get(block.id);
          if (!el) return block;
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return block;
          // Skip blocks far away from the eraser ring
          if (
            clientX < rect.left - radiusPx - 24 ||
            clientX > rect.right + radiusPx + 24 ||
            clientY < rect.top - radiusPx - 24 ||
            clientY > rect.bottom + radiusPx + 24
          ) {
            return block;
          }
          const normX = (clientX - rect.left) / Math.max(1, rect.width);
          const normY = (clientY - rect.top) / Math.max(1, rect.height);
          const kept = block.strokes.filter(
            (stroke) =>
              !isPointNearStroke(stroke, normX, normY, rect.width, rect.height, radiusPx),
          );
          if (kept.length !== block.strokes.length) {
            erasedAny = true;
            return { ...block, strokes: kept.length > 0 ? kept : undefined };
          }
          return block;
        });
        if (!erasedAny) return false;
        pushUndoSnapshot(current, false);
        blocksRef.current = next;
        setBlocks(next);
        notifyAnnotations(next);
        return true;
      },
      [pushUndoSnapshot, notifyAnnotations],
    );

    const clearAllStrokes = useCallback(() => {
      const current = blocksRef.current;
      const any = current.some((b) => b.strokes && b.strokes.length > 0);
      if (!any) return;
      pushUndoSnapshot(current, false);
      const next = current.map((b) => (b.strokes ? { ...b, strokes: undefined } : b));
      blocksRef.current = next;
      setBlocks(next);
      notifyAnnotations(next);
    }, [pushUndoSnapshot, notifyAnnotations]);

    const hasAnyStrokes = useCallback(
      () => blocksRef.current.some((b) => b.strokes && b.strokes.length > 0),
      [],
    );

    useImperativeHandle(
      ref,
      () => ({
        undo: handleUndo,
        redo: handleRedo,
        setBlockType: toggleBlockType,
        insertDivider: insertDividerBlock,
        inlineFormat: applyInlineCommand,
        applyTextColor,
        focusLast: focusLastBlock,
        flushPending: emitMarkdownNow,
        blur: blurEditor,
        hitTestBlockAt,
        getBlockAnnotations,
        addStrokeToBlock,
        eraseStrokesAt,
        eraseStrokesNearPoint,
        clearAllStrokes,
        hasAnyStrokes,
      }),
      [
        handleUndo,
        handleRedo,
        toggleBlockType,
        insertDividerBlock,
        applyInlineCommand,
        applyTextColor,
        focusLastBlock,
        emitMarkdownNow,
        blurEditor,
        hitTestBlockAt,
        getBlockAnnotations,
        addStrokeToBlock,
        eraseStrokesAt,
        eraseStrokesNearPoint,
        clearAllStrokes,
        hasAnyStrokes,
      ],
    );

    const handleToggleTodo = useCallback(
      (id: string) => {
        const next = blocksRef.current.map((b) =>
          b.id === id ? { ...b, checked: !b.checked } : b,
        );
        commitBlocks(next);
      },
      [commitBlocks],
    );

    const handleRemoveDivider = useCallback(
      (id: string) => {
        const next = blocksRef.current.filter((b) => b.id !== id);
        commitBlocks(next);
      },
      [commitBlocks],
    );

    const originIndex = dragState ? blocks.findIndex((b) => b.id === dragState.id) : -1;

    return (
      <div
        ref={containerRef}
        className={`flex flex-col gap-0.5 pt-1 ${
          compactBottom ? 'pb-2' : 'min-h-[260px] flex-1 pb-20'
        }`}
        onFocus={() => setIsFocused(true)}
        onBlur={(event) => {
          const next = event.relatedTarget as Node | null;
          if (!next || !containerRef.current?.contains(next)) {
            setIsFocused(false);
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const last = blocksRef.current[blocksRef.current.length - 1];
            if (last && last.type !== 'divider') {
              focusElAtEnd(blockElsRef.current.get(last.id));
            }
          }
        }}
      >
        {blocks.map((block, index) => {
          const isDragging = dragState?.id === block.id;
          const showDropLineBefore =
            dragState !== null &&
            dragState.id !== block.id &&
            dragState.targetIndex === index &&
            originIndex > index;
          const showDropLineAfter =
            dragState !== null &&
            dragState.id !== block.id &&
            dragState.targetIndex === index &&
            originIndex < index;

          return (
            <EditableBlock
              key={block.id}
              block={block}
              domSyncVersion={domSyncVersion}
              isOnlyBlock={blocks.length === 1}
              arrangeMode={arrangeMode}
              isDragging={isDragging}
              dragOffsetY={isDragging ? dragState.offsetY : 0}
              showDropLineBefore={showDropLineBefore}
              showDropLineAfter={showDropLineAfter}
              fallbackPlaceholder={placeholder}
              registerEl={registerEl}
              registerRowEl={registerRowEl}
              onFocus={handleBlockFocus}
              onInput={handleBlockInput}
              onCompositionStart={handleCompositionStart}
              onCompositionEnd={handleCompositionEnd}
              onKeyDown={handleBlockKeyDown}
              onPaste={handlePaste}
              onToggleTodo={handleToggleTodo}
              onRemoveDivider={handleRemoveDivider}
              onDragHandlePointerDown={handleDragHandlePointerDown}
            />
          );
        })}
      </div>
    );
  },
);
