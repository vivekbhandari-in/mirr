import {
  Bold,
  Check,
  CheckSquare,
  GripVertical,
  Heading,
  Highlighter,
  Italic,
  List,
  Minus,
  Quote,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  blocksToMarkdown,
  createEmptyBlock,
  detectBlockShortcut,
  inlineMarkdownToHtml,
  markdownToBlocks,
  sanitizeInlineHtml,
  type BlockType,
  type EditorBlock,
} from './notionBlocks';

interface NotionEditorProps {
  sessionKey: string;
  initialMarkdown: string;
  placeholder: string;
  onChangeMarkdown: (markdown: string) => void;
}

const HEADING_OPTIONS: readonly { type: BlockType; label: string; weight: number }[] = [
  { type: 'h1', label: 'H1', weight: 700 },
  { type: 'h2', label: 'H2', weight: 600 },
  { type: 'h3', label: 'H3', weight: 600 },
  { type: 'h4', label: 'H4', weight: 500 },
];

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
  isOnlyBlock: boolean;
  isActive: boolean;
  isDragging: boolean;
  dragOffsetY: number;
  showDropLineBefore: boolean;
  showDropLineAfter: boolean;
  fallbackPlaceholder: string;
  registerEl: (id: string, el: HTMLDivElement | null) => void;
  registerRowEl: (id: string, el: HTMLDivElement | null) => void;
  onFocus: (id: string) => void;
  onInput: (id: string, el: HTMLDivElement) => void;
  onKeyDown: (id: string, event: React.KeyboardEvent<HTMLDivElement>) => void;
  onPaste: (id: string, event: React.ClipboardEvent<HTMLDivElement>) => void;
  onToggleTodo: (id: string) => void;
  onRemoveDivider: (id: string) => void;
  onDragHandlePointerDown: (id: string, event: React.PointerEvent<HTMLButtonElement>) => void;
}

function EditableBlock({
  block,
  isOnlyBlock,
  isActive,
  isDragging,
  dragOffsetY,
  showDropLineBefore,
  showDropLineAfter,
  fallbackPlaceholder,
  registerEl,
  registerRowEl,
  onFocus,
  onInput,
  onKeyDown,
  onPaste,
  onToggleTodo,
  onRemoveDivider,
  onDragHandlePointerDown,
}: EditableBlockProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const lastHtmlRef = useRef<string>(block.html);

  // Sync HTML into DOM only when externally changed (never while user is typing!)
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (document.activeElement !== el && el.innerHTML !== block.html) {
      el.innerHTML = block.html;
      lastHtmlRef.current = block.html;
    }
  }, [block.id, block.html]);

  useEffect(() => {
    const el = elRef.current;
    if (el && el.innerHTML !== lastHtmlRef.current) {
      el.innerHTML = lastHtmlRef.current;
    }
  }, []);

  const dragHandle = (
    <button
      type="button"
      tabIndex={-1}
      aria-label="Hold and slide to reorder"
      onPointerDown={(event) => onDragHandlePointerDown(block.id, event)}
      className="mt-[4px] flex h-7 min-h-[28px] w-6 min-w-[24px] flex-none cursor-grab touch-none items-center justify-center rounded-[6px] border-0 bg-transparent p-0 opacity-35 transition-opacity hover:opacity-100 active:cursor-grabbing"
      style={{ color: 'var(--muted)' }}
    >
      <GripVertical size={15} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );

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
        <hr
          className="flex-1 border-0 border-t"
          style={{ borderColor: 'var(--line)' }}
        />
        <button
          type="button"
          onClick={() => onRemoveDivider(block.id)}
          aria-label="Remove divider"
          className="ghost-btn flex h-7 min-h-[28px] w-7 min-w-[28px] items-center justify-center rounded-full border-0 bg-transparent opacity-50 transition-opacity hover:opacity-100 focus:opacity-100"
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
  const showPlaceholder =
    block.html.replace(/<br\s*\/?>/gi, '').trim().length === 0 &&
    (isOnlyBlock || block.type !== 'p' || isActive);
  const placeholderText =
    block.type === 'p' ? fallbackPlaceholder : meta.placeholder;

  const editable = (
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
      onInput={(event) => {
        lastHtmlRef.current = event.currentTarget.innerHTML;
        onInput(block.id, event.currentTarget);
      }}
      onKeyDown={(event) => onKeyDown(block.id, event)}
      onPaste={(event) => onPaste(block.id, event)}
      className={`notion-editable min-w-0 flex-1 break-words outline-none ${meta.className}`}
      style={meta.style}
    />
  );

  let inner: React.ReactNode = editable;
  if (block.type === 'todo') {
    inner = (
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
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
        {editable}
      </div>
    );
  } else if (block.type === 'bullet') {
    inner = (
      <div className="flex min-w-0 flex-1 items-start gap-2.5 pl-1">
        <span
          aria-hidden="true"
          className="mt-[11px] h-1.5 w-1.5 flex-none rounded-full"
          style={{ backgroundColor: 'var(--ink)' }}
        />
        {editable}
      </div>
    );
  } else if (block.type === 'quote') {
    inner = (
      <div
        className="min-w-0 flex-1 border-l-[3px] pl-3.5"
        style={{ borderColor: 'var(--ink)' }}
      >
        {editable}
      </div>
    );
  }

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

function findEnclosingMark(node: Node | null, boundary: HTMLElement): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== boundary) {
    if (cur.nodeType === Node.ELEMENT_NODE && (cur as HTMLElement).tagName.toLowerCase() === 'mark') {
      return cur as HTMLElement;
    }
    cur = cur.parentNode;
  }
  return null;
}

export function NotionEditor({
  sessionKey,
  initialMarkdown,
  placeholder,
  onChangeMarkdown,
}: NotionEditorProps) {
  const [blocks, setBlocks] = useState<EditorBlock[]>(() =>
    markdownToBlocks(initialMarkdown),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [headingsOpen, setHeadingsOpen] = useState(false);

  // Hold-and-slide drag reorder state
  const [dragState, setDragState] = useState<{
    id: string;
    startY: number;
    offsetY: number;
    targetIndex: number;
  } | null>(null);

  const blockElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const rowElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingFocusIdRef = useRef<string | null>(null);
  const blocksRef = useRef<EditorBlock[]>(blocks);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const sessionKeyRef = useRef(sessionKey);
  const dragRef = useRef<{
    id: string;
    startY: number;
    originIndex: number;
    targetIndex: number;
  } | null>(null);

  blocksRef.current = blocks;

  useEffect(() => {
    if (sessionKeyRef.current !== sessionKey) {
      sessionKeyRef.current = sessionKey;
      const next = markdownToBlocks(initialMarkdown);
      blocksRef.current = next;
      setBlocks(next);
      setActiveId(next[0]?.id ?? null);
      setHeadingsOpen(false);
    }
  }, [sessionKey, initialMarkdown]);

  useEffect(() => {
    const focusId = pendingFocusIdRef.current;
    if (!focusId) return;
    pendingFocusIdRef.current = null;
    requestAnimationFrame(() => {
      focusElAtEnd(blockElsRef.current.get(focusId));
    });
  }, [blocks]);

  useEffect(() => {
    if (!headingsOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setHeadingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [headingsOpen]);

  const registerEl = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) blockElsRef.current.set(id, el);
    else blockElsRef.current.delete(id);
  }, []);

  const registerRowEl = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) rowElsRef.current.set(id, el);
    else rowElsRef.current.delete(id);
  }, []);

  const commitBlocks = useCallback(
    (next: EditorBlock[]) => {
      const safe = next.length > 0 ? next : [createEmptyBlock('p')];
      blocksRef.current = safe;
      setBlocks(safe);
      onChangeMarkdown(blocksToMarkdown(safe));
    },
    [onChangeMarkdown],
  );

  // Global pointer move/up listeners for smooth hold-and-slide reordering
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
        const midY = rect.top + rect.height / 2;
        if (event.clientY > midY) {
          targetIndex = i;
        }
      }
      // If dragging above first block midpoint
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
      if (!drag) return;
      if (drag.originIndex === drag.targetIndex) return;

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
    (id: string, el: HTMLDivElement) => {
      const current = blocksRef.current;
      const idx = current.findIndex((b) => b.id === id);
      if (idx === -1) return;
      const block = current[idx]!;

      // Normalize NBSP (\u00a0) from contentEditable so Markdown shortcuts always fire.
      const normalizedText = (el.textContent ?? '').replace(/\u00a0/g, ' ');
      if (block.type === 'p') {
        const shortcut = detectBlockShortcut(normalizedText);
        if (shortcut) {
          if (shortcut.type === 'divider') {
            const divider = createEmptyBlock('divider');
            const after = createEmptyBlock('p');
            const next = [...current];
            next.splice(idx, 1, divider, after);
            pendingFocusIdRef.current = after.id;
            setActiveId(after.id);
            commitBlocks(next);
            return;
          }
          const converted: EditorBlock = {
            ...block,
            type: shortcut.type,
            checked: shortcut.type === 'todo' ? false : undefined,
            html: inlineMarkdownToHtml(shortcut.remainder),
          };
          const next = [...current];
          next[idx] = converted;
          el.innerHTML = converted.html;
          pendingFocusIdRef.current = converted.id;
          commitBlocks(next);
          return;
        }
      }

      const cleanHtml = sanitizeInlineHtml(el.innerHTML);
      const next = [...current];
      next[idx] = { ...block, html: cleanHtml };
      blocksRef.current = next;
      setBlocks(next);
      onChangeMarkdown(blocksToMarkdown(next));
    },
    [commitBlocks, onChangeMarkdown],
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
        pendingFocusIdRef.current = lastPasted.id;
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

      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        if (
          (block.type === 'todo' || block.type === 'bullet' || block.type === 'quote') &&
          plain.trim().length === 0
        ) {
          const next = [...current];
          next[idx] = { ...block, type: 'p', checked: undefined, html: '' };
          pendingFocusIdRef.current = block.id;
          commitBlocks(next);
          return;
        }
        const nextType: BlockType =
          block.type === 'todo' || block.type === 'bullet' || block.type === 'quote'
            ? block.type
            : 'p';
        const newBlock = createEmptyBlock(nextType);
        const next = [...current];
        next.splice(idx + 1, 0, newBlock);
        pendingFocusIdRef.current = newBlock.id;
        setActiveId(newBlock.id);
        commitBlocks(next);
        return;
      }

      if (event.key === 'Backspace' && plain.length === 0) {
        if (block.type !== 'p') {
          event.preventDefault();
          const next = [...current];
          next[idx] = { ...block, type: 'p', checked: undefined, html: '' };
          pendingFocusIdRef.current = block.id;
          commitBlocks(next);
          return;
        }
        if (idx > 0) {
          event.preventDefault();
          const prevBlock = current[idx - 1]!;
          const next = current.filter((b) => b.id !== id);
          pendingFocusIdRef.current =
            prevBlock.type === 'divider' ? current[idx - 2]?.id ?? null : prevBlock.id;
          commitBlocks(next);
        }
        return;
      }

      if (event.key === 'ArrowUp' && idx > 0) {
        const prev = current[idx - 1];
        if (prev && prev.type !== 'divider') {
          const sel = window.getSelection();
          if (sel && sel.isCollapsed && sel.anchorOffset === 0) {
            event.preventDefault();
            focusElAtEnd(blockElsRef.current.get(prev.id));
          }
        }
      }

      if (event.key === 'ArrowDown' && idx < current.length - 1) {
        const nextB = current[idx + 1];
        if (nextB && nextB.type !== 'divider') {
          const sel = window.getSelection();
          if (sel && sel.isCollapsed && sel.anchorOffset >= plain.length) {
            event.preventDefault();
            focusElAtEnd(blockElsRef.current.get(nextB.id));
          }
        }
      }
    },
    [commitBlocks, handleBlockInput],
  );

  const toggleBlockType = useCallback(
    (targetType: BlockType) => {
      const current = blocksRef.current;
      const targetId = activeId ?? current[current.length - 1]?.id;
      const idx = current.findIndex((b) => b.id === targetId);
      if (idx === -1) return;

      const block = current[idx]!;
      const nextType: BlockType = block.type === targetType ? 'p' : targetType;
      const next = [...current];
      next[idx] = {
        ...block,
        type: nextType,
        checked: nextType === 'todo' ? Boolean(block.checked) : undefined,
      };
      pendingFocusIdRef.current = block.id;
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
    pendingFocusIdRef.current = after.id;
    setActiveId(after.id);
    commitBlocks(next);
  }, [activeId, commitBlocks]);

  const applyInlineCommand = useCallback(
    (cmd: 'bold' | 'italic' | 'highlight') => {
      const targetId = activeId ?? blocksRef.current[0]?.id;
      const el = targetId ? blockElsRef.current.get(targetId) : null;
      if (!targetId || !el) return;

      el.focus();
      if (cmd === 'highlight') {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0 && !selection.isCollapsed) {
          const range = selection.getRangeAt(0);
          const existingMark = findEnclosingMark(range.commonAncestorContainer, el);
          if (existingMark) {
            // Un-highlight cleanly instead of nesting <mark><mark>
            const parent = existingMark.parentNode;
            while (existingMark.firstChild) {
              parent?.insertBefore(existingMark.firstChild, existingMark);
            }
            parent?.removeChild(existingMark);
          } else {
            const mark = document.createElement('mark');
            mark.className = 'mark-highlight';
            try {
              range.surroundContents(mark);
            } catch {
              const fragment = range.extractContents();
              mark.appendChild(fragment);
              range.insertNode(mark);
            }
          }
          selection.removeAllRanges();
        }
      } else {
        document.execCommand(cmd);
      }
      handleBlockInput(targetId, el);
    },
    [activeId, handleBlockInput],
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

  const activeBlock = blocks.find((b) => b.id === activeId);
  const originIndex = dragState ? blocks.findIndex((b) => b.id === dragState.id) : -1;

  return (
    <div className="flex flex-1 flex-col gap-2.5">
      {/* Minimal Notion-style inline editing bar */}
      <div
        ref={popoverRef}
        role="toolbar"
        aria-label="Text formatting"
        className="relative flex flex-none items-center gap-0.5 rounded-[14px] border px-1 py-1"
        style={{
          borderColor: 'var(--line)',
          backgroundColor: 'var(--card-subtle)',
        }}
      >
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setHeadingsOpen((prev) => !prev)}
          aria-label="Headings"
          aria-expanded={headingsOpen}
          className={`${headingsOpen || activeBlock?.type.startsWith('h') ? '' : 'ghost-btn'} flex h-9 min-h-[36px] min-w-[38px] items-center justify-center rounded-[10px] border-0 px-2`}
          style={{
            backgroundColor:
              headingsOpen || activeBlock?.type.startsWith('h')
                ? 'var(--ink)'
                : 'transparent',
            color:
              headingsOpen || activeBlock?.type.startsWith('h')
                ? 'var(--card)'
                : 'var(--ink)',
            fontSize: 'var(--text-sm)',
            fontWeight: 600,
          }}
        >
          {activeBlock?.type.startsWith('h') ? (
            activeBlock.type.toUpperCase()
          ) : (
            <Heading size={15} strokeWidth={1.9} aria-hidden="true" />
          )}
        </button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--line)' }} />

        <div className="no-scrollbar flex flex-1 items-center gap-0.5 overflow-x-auto">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyInlineCommand('bold')}
            aria-label="Bold"
            title="Bold (Ctrl+B)"
            className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-[10px] border-0 bg-transparent"
            style={{ color: 'var(--ink)' }}
          >
            <Bold size={15} strokeWidth={2.2} aria-hidden="true" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyInlineCommand('italic')}
            aria-label="Italic"
            title="Italic (Ctrl+I)"
            className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-[10px] border-0 bg-transparent"
            style={{ color: 'var(--ink)' }}
          >
            <Italic size={15} strokeWidth={1.9} aria-hidden="true" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyInlineCommand('highlight')}
            aria-label="Highlight"
            title="Highlight selection"
            className="flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-[10px] border-0"
            style={{
              backgroundColor: 'var(--highlighter)',
              color: 'var(--highlighter-text)',
            }}
          >
            <Highlighter size={14} strokeWidth={2} aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--line)' }} />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleBlockType('todo')}
            aria-label="Checkbox"
            aria-pressed={activeBlock?.type === 'todo'}
            title="Checkbox ([] )"
            className={`${activeBlock?.type === 'todo' ? '' : 'ghost-btn'} flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-[10px] border-0`}
            style={{
              backgroundColor: activeBlock?.type === 'todo' ? 'var(--sage-soft)' : 'transparent',
              color: activeBlock?.type === 'todo' ? 'var(--sage)' : 'var(--ink)',
            }}
          >
            <CheckSquare size={15} strokeWidth={1.85} aria-hidden="true" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleBlockType('bullet')}
            aria-label="Bullet list"
            aria-pressed={activeBlock?.type === 'bullet'}
            title="Bullet list (- )"
            className={`${activeBlock?.type === 'bullet' ? '' : 'ghost-btn'} flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-[10px] border-0`}
            style={{
              backgroundColor: activeBlock?.type === 'bullet' ? 'var(--ink)' : 'transparent',
              color: activeBlock?.type === 'bullet' ? 'var(--card)' : 'var(--ink)',
            }}
          >
            <List size={16} strokeWidth={1.85} aria-hidden="true" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => toggleBlockType('quote')}
            aria-label="Quote"
            aria-pressed={activeBlock?.type === 'quote'}
            title="Quote (> )"
            className={`${activeBlock?.type === 'quote' ? '' : 'ghost-btn'} flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-[10px] border-0`}
            style={{
              backgroundColor: activeBlock?.type === 'quote' ? 'var(--ink)' : 'transparent',
              color: activeBlock?.type === 'quote' ? 'var(--card)' : 'var(--ink)',
            }}
          >
            <Quote size={14} strokeWidth={1.85} aria-hidden="true" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={insertDividerBlock}
            aria-label="Divider line"
            title="Divider (---)"
            className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-[10px] border-0 bg-transparent"
            style={{ color: 'var(--ink)' }}
          >
            <Minus size={16} strokeWidth={1.85} aria-hidden="true" />
          </button>
        </div>

        {headingsOpen && (
          <div
            role="menu"
            aria-label="Heading levels"
            className="heading-popover paper-card absolute top-[calc(100%+6px)] left-0 z-20 flex items-center gap-0.5 rounded-[14px] p-1"
          >
            {HEADING_OPTIONS.map((item) => {
              const selected = activeBlock?.type === item.type;
              return (
                <button
                  key={item.type}
                  type="button"
                  role="menuitem"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    toggleBlockType(item.type);
                    setHeadingsOpen(false);
                  }}
                  aria-label={`Heading ${item.label.slice(1)}`}
                  className={`${selected ? '' : 'ghost-btn'} flex h-9 min-h-[36px] min-w-[42px] items-center justify-center rounded-[10px] border-0 px-2.5`}
                  style={{
                    fontSize: 'var(--text-sm)',
                    fontWeight: item.weight,
                    backgroundColor: selected ? 'var(--ink)' : 'transparent',
                    color: selected ? 'var(--card)' : 'var(--ink)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Live reorderable Notion block canvas */}
      <div
        className="flex min-h-[200px] flex-1 flex-col gap-0.5 py-1"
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
              isOnlyBlock={blocks.length === 1}
              isActive={activeId === block.id}
              isDragging={isDragging}
              dragOffsetY={isDragging ? dragState.offsetY : 0}
              showDropLineBefore={showDropLineBefore}
              showDropLineAfter={showDropLineAfter}
              fallbackPlaceholder={placeholder}
              registerEl={registerEl}
              registerRowEl={registerRowEl}
              onFocus={setActiveId}
              onInput={handleBlockInput}
              onKeyDown={handleBlockKeyDown}
              onPaste={handlePaste}
              onToggleTodo={handleToggleTodo}
              onRemoveDivider={handleRemoveDivider}
              onDragHandlePointerDown={handleDragHandlePointerDown}
            />
          );
        })}
      </div>
    </div>
  );
}
