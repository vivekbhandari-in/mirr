import { InputRule } from '@tiptap/core';
import Highlight from '@tiptap/extension-highlight';
import Placeholder from '@tiptap/extension-placeholder';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { BlockAnnotationRecord, BlockInkStroke } from '../../services/db';
import { isPointNearStroke } from './blockAnnotations';
import { BlockStrokeLayer } from './BlockStrokeLayer';
import { CozyInk } from './cozyInkExtension';
import type { BlockType, CozyInkColor } from './notionBlocks';
import {
  markdownToTiptapDoc,
  resolveTiptapBlockType,
  tiptapDocToMarkdown,
} from './tiptapMarkdown';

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
  selectAll: () => void;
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

interface BlockLayoutEntry {
  index: number;
  text: string;
  top: number;
  left: number;
  width: number;
  height: number;
}

const ExtendedTaskItem = TaskItem.extend({
  addInputRules() {
    const parentRules = this.parent?.() ?? [];
    return [
      ...parentRules,
      new InputRule({
        find: /^\s*\[\s?\]\s$/,
        handler: ({ range, chain }) => {
          chain().deleteRange(range).toggleTaskList().run();
        },
      }),
    ];
  },
});

function collectBlockElements(editorRoot: HTMLElement | null): HTMLElement[] {
  if (!editorRoot) return [];
  const out: HTMLElement[] = [];
  for (const child of Array.from(editorRoot.children)) {
    if (!(child instanceof HTMLElement)) continue;
    const tag = child.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      for (const li of Array.from(child.children)) {
        if (li instanceof HTMLElement) {
          out.push(li);
        }
      }
    } else if (tag === 'blockquote') {
      const paras = Array.from(child.querySelectorAll('p'));
      if (paras.length > 0) {
        out.push(...paras);
      } else {
        out.push(child);
      }
    } else {
      out.push(child);
    }
  }
  return out;
}

function getSelectedBlockTypes(editor: Editor, ignoreEmptyTrailing = false): BlockType[] {
  const { from, to } = editor.state.selection;
  const types: BlockType[] = [];

  editor.state.doc.nodesBetween(from, to, (node) => {
    if (node.type.name === 'taskItem') {
      types.push('todo');
      return false;
    }
    if (node.type.name === 'listItem') {
      types.push('bullet');
      return false;
    }
    if (node.type.name === 'blockquote') {
      types.push('quote');
      return false;
    }
    if (node.type.name === 'heading') {
      const level = Math.min(4, Math.max(1, Number(node.attrs.level) || 1));
      types.push(`h${level}` as BlockType);
      return false;
    }
    if (node.type.name === 'horizontalRule') {
      types.push('divider');
      return false;
    }
    if (node.type.name === 'paragraph') {
      if (ignoreEmptyTrailing && node.textContent.trim().length === 0) {
        return false;
      }
      types.push('p');
      return false;
    }
    return true;
  });

  return types;
}

function normalizeText(raw: string): string {
  return raw.replace(/\u00a0/g, ' ').trim();
}

function cloneAnnotations(
  records: readonly BlockAnnotationRecord[],
): BlockAnnotationRecord[] {
  return records.map((rec) => ({
    blockIndex: rec.blockIndex,
    textSnapshot: rec.textSnapshot,
    strokes: rec.strokes.map((s) => ({ ...s, points: [...s.points] })),
  }));
}

function matchRecordToBlock(
  records: readonly BlockAnnotationRecord[],
  blockIndex: number,
  text: string,
): BlockAnnotationRecord | undefined {
  const direct = records.find(
    (r) => r.blockIndex === blockIndex && r.textSnapshot === text,
  );
  if (direct) return direct;
  return records.find((r) => r.textSnapshot === text);
}

/**
 * Modern single-document rich-text editor powered by Tiptap (ProseMirror).
 *
 * - Atomic transactions & unified Selection/Range across all blocks
 * - Exact caret-restoring Undo/Redo history
 * - Built-in InputRules: "# ".."#### ", "[] ", "- [ ] ", "- ", "* ", "> ", "---"
 * - Zero document.execCommand, zero manual multi-contentEditable desync
 * - Lossless ProseMirror JSON <-> MIRR Markdown round-tripping
 * - Live text-anchored vector annotations (`BlockStrokeLayer`) synced via ResizeObserver
 */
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
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const sessionKeyRef = useRef(sessionKey);
    const emitTimerRef = useRef<number | null>(null);
    const emitDirtyRef = useRef(false);
    const annotationsRef = useRef<BlockAnnotationRecord[]>(
      cloneAnnotations(initialBlockAnnotations ?? []),
    );
    const onChangeMarkdownRef = useRef(onChangeMarkdown);
    const onBlockAnnotationsChangeRef = useRef(onBlockAnnotationsChange);
    const onSelectionStateChangeRef = useRef(onSelectionStateChange);
    const lastEmittedSelectionRef = useRef<EditorSelectionState | null>(null);

    onChangeMarkdownRef.current = onChangeMarkdown;
    onBlockAnnotationsChangeRef.current = onBlockAnnotationsChange;
    onSelectionStateChangeRef.current = onSelectionStateChange;

    const [annotations, setAnnotations] = useState<BlockAnnotationRecord[]>(() =>
      cloneAnnotations(initialBlockAnnotations ?? []),
    );
    const [layouts, setLayouts] = useState<BlockLayoutEntry[]>([]);
    const [topLevelCount, setTopLevelCount] = useState(1);

    const measureBlocks = useCallback(() => {
      const host = wrapperRef.current;
      const root = host?.querySelector<HTMLElement>('.tiptap');
      if (!host || !root) {
        setLayouts([]);
        return;
      }
      const hostRect = host.getBoundingClientRect();
      const els = collectBlockElements(root);
      const next: BlockLayoutEntry[] = els.map((el, index) => {
        const rect = el.getBoundingClientRect();
        return {
          index,
          text: normalizeText(el.textContent ?? ''),
          top: rect.top - hostRect.top,
          left: rect.left - hostRect.left,
          width: rect.width,
          height: rect.height,
        };
      });
      setLayouts(next);
    }, []);

    const pruneOrphanAnnotations = useCallback(() => {
      const host = wrapperRef.current;
      const root = host?.querySelector<HTMLElement>('.tiptap');
      if (!root) return;
      const els = collectBlockElements(root);
      const current = annotationsRef.current;
      if (current.length === 0) return;

      const texts = els.map((el) => normalizeText(el.textContent ?? ''));
      let changed = false;
      const next: BlockAnnotationRecord[] = [];

      for (const rec of current) {
        if (!rec.strokes || rec.strokes.length === 0) {
          changed = true;
          continue;
        }
        let matchIdx = -1;
        if (texts[rec.blockIndex] === rec.textSnapshot && rec.textSnapshot.length > 0) {
          matchIdx = rec.blockIndex;
        } else {
          matchIdx = texts.findIndex((t) => t === rec.textSnapshot && t.length > 0);
        }
        if (matchIdx === -1) {
          changed = true;
          continue;
        }
        if (matchIdx !== rec.blockIndex) {
          changed = true;
          next.push({ ...rec, blockIndex: matchIdx });
        } else {
          next.push(rec);
        }
      }

      if (changed) {
        annotationsRef.current = next;
        setAnnotations(next);
        onBlockAnnotationsChangeRef.current?.(cloneAnnotations(next));
      }
    }, []);

    const emitSelectionState = useCallback((ed: Editor | null) => {
      if (!ed) return;
      const nextState: EditorSelectionState = {
        hasSelection: !ed.state.selection.empty,
        activeBlockType: resolveTiptapBlockType(getSelectedBlockTypes(ed)),
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
        isFocused: ed.isFocused,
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
    }, []);

    const emitMarkdownNow = useCallback((ed: Editor | null) => {
      if (emitTimerRef.current !== null) {
        window.clearTimeout(emitTimerRef.current);
        emitTimerRef.current = null;
      }
      if (!emitDirtyRef.current || !ed) return;
      emitDirtyRef.current = false;
      onChangeMarkdownRef.current(tiptapDocToMarkdown(ed.getJSON()));
    }, []);

    const editor = useEditor({
      immediatelyRender: true,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3, 4] },
          link: false,
          trailingNode: false,
        }),
        Highlight.configure({
          multicolor: false,
          HTMLAttributes: { class: 'mark-highlight' },
        }),
        TaskList,
        ExtendedTaskItem.configure({
          nested: false,
        }),
        Placeholder.configure({
          placeholder,
          showOnlyWhenEditable: true,
          showOnlyCurrent: false,
        }),
        CozyInk,
      ],
      content: markdownToTiptapDoc(initialMarkdown),
      editorProps: {
        attributes: {
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': 'Journal text',
          class: 'notion-editable tiptap-doc outline-none',
        },
      },
      onCreate: () => {
        // State sync runs safely in useEffect([editor]) after React mounts.
      },
      onUpdate: ({ editor: ed }) => {
        setTopLevelCount(ed.state.doc.childCount);
        emitDirtyRef.current = true;
        if (emitTimerRef.current !== null) {
          window.clearTimeout(emitTimerRef.current);
        }
        emitTimerRef.current = window.setTimeout(() => {
          emitTimerRef.current = null;
          if (!emitDirtyRef.current) return;
          emitDirtyRef.current = false;
          onChangeMarkdownRef.current(tiptapDocToMarkdown(ed.getJSON()));
        }, 120);
        emitSelectionState(ed);
        pruneOrphanAnnotations();
        requestAnimationFrame(measureBlocks);
      },
      onSelectionUpdate: ({ editor: ed }) => {
        emitSelectionState(ed);
      },
      onFocus: ({ editor: ed }) => {
        emitSelectionState(ed);
      },
      onBlur: ({ editor: ed }) => {
        emitMarkdownNow(ed);
        emitSelectionState(ed);
      },
    });

    // Initial sync after editor mounts (avoids React state update during render)
    useEffect(() => {
      if (!editor) return;
      setTopLevelCount(editor.state.doc.childCount);
      emitSelectionState(editor);
      requestAnimationFrame(measureBlocks);
    }, [editor, emitSelectionState, measureBlocks]);

    // Sync session changes cleanly when switching dates
    useEffect(() => {
      if (!editor) return;
      if (sessionKeyRef.current === sessionKey) return;
      sessionKeyRef.current = sessionKey;
      if (emitTimerRef.current !== null) {
        window.clearTimeout(emitTimerRef.current);
        emitTimerRef.current = null;
      }
      emitDirtyRef.current = false;
      editor.commands.setContent(markdownToTiptapDoc(initialMarkdown), { emitUpdate: false });
      const nextAnn = cloneAnnotations(initialBlockAnnotations ?? []);
      annotationsRef.current = nextAnn;
      setAnnotations(nextAnn);
      setTopLevelCount(editor.state.doc.childCount);
      emitSelectionState(editor);
      requestAnimationFrame(measureBlocks);
    }, [
      editor,
      sessionKey,
      initialMarkdown,
      initialBlockAnnotations,
      emitSelectionState,
      measureBlocks,
    ]);

    // Flush timer cleanup on unmount
    useEffect(() => {
      return () => {
        if (emitTimerRef.current !== null) {
          window.clearTimeout(emitTimerRef.current);
          emitTimerRef.current = null;
        }
      };
    }, []);

    // Keep vector annotation overlays locked to text reflow on resize / orientation change
    useEffect(() => {
      const host = wrapperRef.current;
      if (!host) return;
      measureBlocks();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => measureBlocks());
        observer.observe(host);
        return () => observer.disconnect();
      }
      window.addEventListener('resize', measureBlocks);
      return () => window.removeEventListener('resize', measureBlocks);
    }, [measureBlocks]);

    const applyBlockType = useCallback(
      (targetType: BlockType) => {
        if (!editor) return;
        const chain = editor.chain().focus();
        if (targetType === 'p') {
          if (editor.isActive('taskList')) chain.liftListItem('taskItem').run();
          else if (editor.isActive('bulletList')) chain.liftListItem('listItem').run();
          else if (editor.isActive('blockquote')) chain.toggleBlockquote().run();
          else chain.setParagraph().run();
        } else if (targetType === 'h1' || targetType === 'h2' || targetType === 'h3' || targetType === 'h4') {
          const level = Number(targetType[1]) as 1 | 2 | 3 | 4;
          chain.toggleHeading({ level }).run();
        } else if (targetType === 'todo') {
          const selectedTypes = getSelectedBlockTypes(editor, true);
          const allTodo =
            selectedTypes.length > 0 && selectedTypes.every((t) => t === 'todo');
          if (allTodo) {
            if (!chain.liftListItem('taskItem').run()) {
              editor.chain().focus().toggleTaskList().run();
            }
          } else {
            chain.toggleTaskList().run();
          }
        } else if (targetType === 'bullet') {
          const selectedTypes = getSelectedBlockTypes(editor, true);
          const allBullet =
            selectedTypes.length > 0 && selectedTypes.every((t) => t === 'bullet');
          if (allBullet) {
            if (!chain.liftListItem('listItem').run()) {
              editor.chain().focus().toggleBulletList().run();
            }
          } else {
            chain.toggleBulletList().run();
          }
        } else if (targetType === 'quote') {
          chain.toggleBlockquote().run();
        } else if (targetType === 'divider') {
          chain.setHorizontalRule().run();
        }
        emitSelectionState(editor);
      },
      [editor, emitSelectionState],
    );

    const applyInline = useCallback(
      (cmd: InlineFormatCmd) => {
        if (!editor) return;
        const chain = editor.chain().focus();
        if (cmd === 'bold') chain.toggleBold().run();
        else if (cmd === 'italic') chain.toggleItalic().run();
        else if (cmd === 'underline') chain.toggleUnderline().run();
        else if (cmd === 'strike') chain.toggleStrike().run();
        else if (cmd === 'code') chain.toggleCode().run();
        else if (cmd === 'highlight') chain.toggleHighlight().run();
        emitSelectionState(editor);
      },
      [editor, emitSelectionState],
    );

    const applyColor = useCallback(
      (color: CozyInkColor | null) => {
        if (!editor) return;
        const chain = editor.chain().focus();
        if (!color) {
          chain.unsetMark('cozyInk').run();
        } else if (editor.isActive('cozyInk', { color })) {
          chain.unsetMark('cozyInk').run();
        } else {
          chain.setMark('cozyInk', { color }).run();
        }
        emitSelectionState(editor);
      },
      [editor, emitSelectionState],
    );

    const moveTopLevelBlock = useCallback(
      (index: number, delta: -1 | 1) => {
        if (!editor) return;
        const docJson = editor.getJSON();
        const items = [...(docJson.content ?? [])];
        const target = index + delta;
        if (target < 0 || target >= items.length) return;
        const [moved] = items.splice(index, 1);
        if (!moved) return;
        items.splice(target, 0, moved);
        editor.commands.setContent({ type: 'doc', content: items }, { emitUpdate: true });
        requestAnimationFrame(measureBlocks);
      },
      [editor, measureBlocks],
    );

    const hitTestBlockAt = useCallback((clientX: number, clientY: number): BlockHitTarget | null => {
      const root = wrapperRef.current?.querySelector<HTMLElement>('.tiptap');
      if (!root) return null;
      const els = collectBlockElements(root);
      let closest: { id: string; rect: DOMRect; dist: number } | null = null;

      els.forEach((el, index) => {
        if (el.tagName.toLowerCase() === 'hr') return;
        const text = normalizeText(el.textContent ?? '');
        if (!text) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const withinX = clientX >= rect.left - 16 && clientX <= rect.right + 16;
        const withinY = clientY >= rect.top - 10 && clientY <= rect.bottom + 10;
        if (withinX && withinY) {
          closest = { id: `${index}`, rect, dist: 0 };
          return;
        }
        const dy =
          clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
        if (dy <= 32 && (!closest || dy < closest.dist)) {
          closest = { id: `${index}`, rect, dist: dy };
        }
      });

      const found = closest as { id: string; rect: DOMRect; dist: number } | null;
      return found ? { blockId: found.id, rect: found.rect } : null;
    }, []);

    const updateAnnotations = useCallback((next: BlockAnnotationRecord[]) => {
      annotationsRef.current = next;
      setAnnotations(next);
      onBlockAnnotationsChangeRef.current?.(cloneAnnotations(next));
    }, []);

    const addStrokeToBlock = useCallback(
      (blockId: string, stroke: BlockInkStroke) => {
        const idx = Number(blockId);
        const root = wrapperRef.current?.querySelector<HTMLElement>('.tiptap');
        if (!root || Number.isNaN(idx)) return;
        const els = collectBlockElements(root);
        const target = els[idx];
        if (!target) return;
        const snapshot = normalizeText(target.textContent ?? '');
        if (!snapshot) return;

        const current = cloneAnnotations(annotationsRef.current);
        const existingIdx = current.findIndex(
          (r) => r.blockIndex === idx && r.textSnapshot === snapshot,
        );
        if (existingIdx !== -1) {
          current[existingIdx]!.strokes.push(stroke);
        } else {
          current.push({
            blockIndex: idx,
            textSnapshot: snapshot,
            strokes: [stroke],
          });
        }
        updateAnnotations(current);
      },
      [updateAnnotations],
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
        const idx = Number(blockId);
        let erasedAny = false;
        const next = cloneAnnotations(annotationsRef.current)
          .map((rec) => {
            if (rec.blockIndex !== idx) return rec;
            const kept = rec.strokes.filter(
              (s) => !isPointNearStroke(s, normX, normY, boxWidth, boxHeight, radiusPx),
            );
            if (kept.length !== rec.strokes.length) erasedAny = true;
            return { ...rec, strokes: kept };
          })
          .filter((rec) => rec.strokes.length > 0);
        if (erasedAny) updateAnnotations(next);
        return erasedAny;
      },
      [updateAnnotations],
    );

    const eraseStrokesNearPoint = useCallback(
      (clientX: number, clientY: number, radiusPx = 28): boolean => {
        const root = wrapperRef.current?.querySelector<HTMLElement>('.tiptap');
        if (!root) return false;
        const els = collectBlockElements(root);
        let erasedAny = false;

        const next = cloneAnnotations(annotationsRef.current)
          .map((rec) => {
            const el = els[rec.blockIndex];
            if (!el) return rec;
            const rect = el.getBoundingClientRect();
            if (
              rect.width <= 0 ||
              rect.height <= 0 ||
              clientX < rect.left - radiusPx - 24 ||
              clientX > rect.right + radiusPx + 24 ||
              clientY < rect.top - radiusPx - 24 ||
              clientY > rect.bottom + radiusPx + 24
            ) {
              return rec;
            }
            const normX = (clientX - rect.left) / Math.max(1, rect.width);
            const normY = (clientY - rect.top) / Math.max(1, rect.height);
            const kept = rec.strokes.filter(
              (s) => !isPointNearStroke(s, normX, normY, rect.width, rect.height, radiusPx),
            );
            if (kept.length !== rec.strokes.length) erasedAny = true;
            return { ...rec, strokes: kept };
          })
          .filter((rec) => rec.strokes.length > 0);

        if (erasedAny) updateAnnotations(next);
        return erasedAny;
      },
      [updateAnnotations],
    );

    const clearAllStrokes = useCallback(() => {
      if (annotationsRef.current.length === 0) return;
      updateAnnotations([]);
    }, [updateAnnotations]);

    useImperativeHandle(
      ref,
      () => ({
        undo: () => {
          editor?.chain().focus().undo().run();
          emitSelectionState(editor);
        },
        redo: () => {
          editor?.chain().focus().redo().run();
          emitSelectionState(editor);
        },
        setBlockType: (type: BlockType) => {
          applyBlockType(type);
        },
        insertDivider: () => {
          editor?.chain().focus().setHorizontalRule().run();
        },
        inlineFormat: applyInline,
        applyTextColor: applyColor,
        focusLast: () => {
          editor?.chain().focus('end').run();
        },
        selectAll: () => {
          editor?.chain().focus().selectAll().run();
        },
        flushPending: () => emitMarkdownNow(editor),
        blur: () => {
          emitMarkdownNow(editor);
          editor?.commands.blur();
        },
        hitTestBlockAt,
        getBlockAnnotations: () => cloneAnnotations(annotationsRef.current),
        addStrokeToBlock,
        eraseStrokesAt,
        eraseStrokesNearPoint,
        clearAllStrokes,
        hasAnyStrokes: () => annotationsRef.current.length > 0,
      }),
      [
        editor,
        applyBlockType,
        applyInline,
        applyColor,
        emitMarkdownNow,
        emitSelectionState,
        hitTestBlockAt,
        addStrokeToBlock,
        eraseStrokesAt,
        eraseStrokesNearPoint,
        clearAllStrokes,
      ],
    );

    return (
      <div
        ref={wrapperRef}
        className={`relative flex flex-col pt-1 ${
          compactBottom ? 'pb-2' : 'min-h-[260px] flex-1 pb-20'
        }`}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            editor?.chain().focus('end').run();
          }
        }}
      >
        <EditorContent editor={editor} />

        {/* Text-anchored vector stroke overlays synced to live ProseMirror blocks */}
        {annotations.length > 0 &&
          layouts.map((layout) => {
            if (!layout.text || layout.width <= 0 || layout.height <= 0) return null;
            const rec = matchRecordToBlock(annotations, layout.index, layout.text);
            if (!rec || rec.strokes.length === 0) return null;
            return (
              <div
                key={`ann-${layout.index}-${rec.textSnapshot}`}
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  top: `${layout.top}px`,
                  left: `${layout.left}px`,
                  width: `${layout.width}px`,
                  height: `${layout.height}px`,
                }}
              >
                <BlockStrokeLayer strokes={rec.strokes} />
              </div>
            );
          })}

        {/* Clean block reorder controls when Arrange mode is active */}
        {arrangeMode && topLevelCount > 1 && (
          <div
            role="group"
            aria-label="Reorder blocks"
            className="mt-3 flex flex-wrap gap-1.5 rounded-[14px] border p-2"
            style={{
              borderColor: 'var(--line)',
              backgroundColor: 'var(--card-subtle)',
            }}
          >
            {Array.from({ length: topLevelCount }).map((_, idx) => (
              <div
                key={`move-${idx}`}
                className="flex items-center gap-0.5 rounded-full border px-2 py-0.5"
                style={{ borderColor: 'var(--line)', backgroundColor: 'var(--card)' }}
              >
                <span style={{ fontSize: '11px', color: 'var(--muted)' }}>#{idx + 1}</span>
                <button
                  type="button"
                  disabled={idx === 0}
                  aria-label={`Move block ${idx + 1} up`}
                  onClick={() => moveTopLevelBlock(idx, -1)}
                  className="ghost-btn flex h-7 min-h-[28px] w-7 min-w-[28px] items-center justify-center rounded-full border-0 bg-transparent p-0"
                  style={{ opacity: idx === 0 ? 0.3 : 1 }}
                >
                  <ArrowUp size={13} strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={idx === topLevelCount - 1}
                  aria-label={`Move block ${idx + 1} down`}
                  onClick={() => moveTopLevelBlock(idx, 1)}
                  className="ghost-btn flex h-7 min-h-[28px] w-7 min-w-[28px] items-center justify-center rounded-full border-0 bg-transparent p-0"
                  style={{ opacity: idx === topLevelCount - 1 ? 0.3 : 1 }}
                >
                  <ArrowDown size={13} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  },
);
