import {
  ArrowUpDown,
  Bold,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Code2,
  Highlighter,
  Italic,
  Keyboard,
  List,
  Lock,
  Minus,
  Plus,
  Quote,
  Redo2,
  Sparkles,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { COZY_INK_COLORS, type BlockType, type CozyInkColor } from './notionBlocks';

interface KeyboardGlassBarProps {
  visible: boolean;
  keyboardOffset: number;
  keyboardOpen: boolean;
  hasSelection: boolean;
  activeBlockType: BlockType | 'mixed';
  canUndo: boolean;
  canRedo?: boolean;
  drawOpen: boolean;
  annotateOpen: boolean;
  arrangeMode: boolean;
  onUndo: () => void;
  onRedo?: () => void;
  onToggleDraw: () => void;
  onToggleAnnotate: () => void;
  onToggleArrange: () => void;
  onTogglePrompts: () => void;
  onToggleSeal: () => void;
  onBlockType: (type: BlockType) => void;
  onInsertDivider: () => void;
  onInlineFormat: (cmd: 'bold' | 'italic' | 'underline' | 'strike' | 'code' | 'highlight') => void;
  onTextColor: (color: CozyInkColor | null) => void;
  onDismissKeyboard: () => void;
  onShowKeyboard: () => void;
}

const STYLE_OPTIONS: readonly { type: BlockType; label: string; weight: number }[] = [
  { type: 'h1', label: 'H1', weight: 700 },
  { type: 'h2', label: 'H2', weight: 600 },
  { type: 'h3', label: 'H3', weight: 600 },
  { type: 'h4', label: 'H4', weight: 500 },
  { type: 'p', label: 'Body', weight: 400 },
];

function KeyboardToggleIcon({ open }: { open: boolean }) {
  return (
    <span className="relative inline-flex items-center justify-center" aria-hidden="true">
      <Keyboard size={17} strokeWidth={1.75} />
      {open ? (
        <ChevronDown
          size={10}
          strokeWidth={2.5}
          className="ml-[1px] translate-y-[1px]"
          style={{ color: 'var(--muted)' }}
        />
      ) : (
        <ChevronUp
          size={10}
          strokeWidth={2.5}
          className="ml-[1px] -translate-y-[1px]"
          style={{ color: 'var(--pen-blue)' }}
        />
      )}
    </span>
  );
}

/**
 * Pixel-crafted liquid-glass floating bottom bar riding directly above the
 * mobile virtual keyboard via rAF-coalesced visualViewport translate3d.
 *
 * - Idle state:           ( Aa  ↶ | +  ~blue | ⌨▾ / ⌨▴ )
 * - Text-selected state:  ( Aa  B  I  U  S  ~  </>  Highlight | ⌨▾ / ⌨▴ )
 */
export const KeyboardGlassBar = memo(function KeyboardGlassBar({
  visible,
  keyboardOffset,
  keyboardOpen,
  hasSelection,
  activeBlockType,
  canUndo,
  canRedo = false,
  drawOpen,
  annotateOpen,
  arrangeMode,
  onUndo,
  onRedo,
  onToggleDraw,
  onToggleAnnotate,
  onToggleArrange,
  onTogglePrompts,
  onToggleSeal,
  onBlockType,
  onInsertDivider,
  onInlineFormat,
  onTextColor,
  onDismissKeyboard,
  onShowKeyboard,
}: KeyboardGlassBarProps) {
  const [menu, setMenu] = useState<'none' | 'style' | 'insert'>('none');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (menu === 'none') return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setMenu('none');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [menu]);

  useEffect(() => {
    if (!visible) setMenu('none');
  }, [visible]);

  if (!visible) return null;

  const bottomBase = keyboardOffset > 0 ? 10 : 16;

  const handleKeyboardToggle = () => {
    setMenu('none');
    if (keyboardOpen) {
      onDismissKeyboard();
    } else {
      onShowKeyboard();
    }
  };

  return (
    <div
      ref={containerRef}
      style={{
        bottom:
          keyboardOffset > 0
            ? `${bottomBase}px`
            : `calc(${bottomBase}px + env(safe-area-inset-bottom, 0px))`,
        transform: `translate3d(-50%, -${keyboardOffset}px, 0)`,
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
      }}
      className="fixed left-1/2 z-50 flex w-[min(450px,calc(100%-20px))] flex-col items-center gap-2"
    >
      {/* Glass Style Menu (Aa): Headings + Blocks + Cozy text colors */}
      {menu === 'style' && (
        <div
          role="menu"
          aria-label="Text styles"
          className="glass-popover flex w-full flex-col gap-2.5 rounded-[22px] p-2.5"
        >
          <div className="flex items-center justify-between gap-1">
            {STYLE_OPTIONS.map((opt) => {
              const selected = activeBlockType === opt.type;
              return (
                <button
                  key={opt.type}
                  type="button"
                  role="menuitem"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onBlockType(opt.type);
                    setMenu('none');
                  }}
                  className="flex h-10 min-h-[40px] flex-1 items-center justify-center rounded-full border-0 px-2"
                  style={{
                    backgroundColor: selected ? 'var(--ink)' : 'transparent',
                    color: selected ? 'var(--card)' : 'var(--ink)',
                    fontSize: 'var(--text-sm)',
                    fontWeight: opt.weight,
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="h-px w-full" style={{ backgroundColor: 'var(--line)' }} />

          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onBlockType('todo');
                setMenu('none');
              }}
              className="ghost-btn flex h-10 min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-[14px] border-0 bg-transparent"
              style={{
                color: activeBlockType === 'todo' ? 'var(--sage)' : 'var(--ink)',
                fontSize: 'var(--text-sm)',
              }}
              aria-label="Checklist"
            >
              <CheckSquare size={16} strokeWidth={1.85} aria-hidden="true" />
            </button>
            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onBlockType('bullet');
                setMenu('none');
              }}
              className="ghost-btn flex h-10 min-h-[40px] items-center justify-center rounded-[14px] border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
              aria-label="Bullet list"
            >
              <List size={17} strokeWidth={1.85} aria-hidden="true" />
            </button>
            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onBlockType('quote');
                setMenu('none');
              }}
              className="ghost-btn flex h-10 min-h-[40px] items-center justify-center rounded-[14px] border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
              aria-label="Quote"
            >
              <Quote size={15} strokeWidth={1.85} aria-hidden="true" />
            </button>
            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onInsertDivider();
                setMenu('none');
              }}
              className="ghost-btn flex h-10 min-h-[40px] items-center justify-center rounded-[14px] border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
              aria-label="Divider line"
            >
              <Minus size={17} strokeWidth={1.85} aria-hidden="true" />
            </button>
          </div>

          <div className="h-px w-full" style={{ backgroundColor: 'var(--line)' }} />

          {/* Cozy text color palette */}
          <div className="flex items-center justify-between gap-1 px-1" role="group" aria-label="Text color">
            <button
              type="button"
              role="menuitem"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onTextColor(null);
                setMenu('none');
              }}
              aria-label="Default text color"
              title="Default"
              className="ghost-btn flex h-9 min-h-[36px] min-w-[36px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
            >
              <span
                aria-hidden="true"
                className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--ink)',
                  color: 'var(--card)',
                }}
              >
                A
              </span>
            </button>
            {COZY_INK_COLORS.map((swatch) => (
              <button
                key={swatch.id}
                type="button"
                role="menuitem"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onTextColor(swatch.id);
                  setMenu('none');
                }}
                aria-label={`${swatch.label} text color`}
                title={swatch.label}
                className="ghost-btn flex h-9 min-h-[36px] min-w-[36px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              >
                <span
                  aria-hidden="true"
                  className="block h-5 w-5 rounded-full"
                  style={{
                    backgroundColor: swatch.cssVar,
                    boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.14)',
                  }}
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Glass Insert Menu (+) */}
      {menu === 'insert' && (
        <div
          role="menu"
          aria-label="Insert block"
          className="glass-popover grid w-full grid-cols-3 gap-1.5 rounded-[22px] p-2.5"
        >
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onBlockType('todo');
              setMenu('none');
            }}
            className="ghost-btn flex h-11 min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] border-0 bg-transparent px-2"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
          >
            <CheckSquare size={15} strokeWidth={1.85} aria-hidden="true" />
            <span>Check</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onBlockType('bullet');
              setMenu('none');
            }}
            className="ghost-btn flex h-11 min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] border-0 bg-transparent px-2"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
          >
            <List size={15} strokeWidth={1.85} aria-hidden="true" />
            <span>List</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onInsertDivider();
              setMenu('none');
            }}
            className="ghost-btn flex h-11 min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] border-0 bg-transparent px-2"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
          >
            <Minus size={15} strokeWidth={1.85} aria-hidden="true" />
            <span>Line</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onTogglePrompts();
              setMenu('none');
            }}
            className="ghost-btn flex h-11 min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] border-0 bg-transparent px-2"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
          >
            <Sparkles size={14} strokeWidth={1.85} aria-hidden="true" />
            <span>Prompt</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onToggleSeal();
              setMenu('none');
            }}
            className="ghost-btn flex h-11 min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] border-0 bg-transparent px-2"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
          >
            <Lock size={14} strokeWidth={1.85} aria-hidden="true" />
            <span>Seal</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onToggleAnnotate();
              setMenu('none');
            }}
            className="ghost-btn flex h-11 min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] border-0 bg-transparent px-2"
            style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)' }}
          >
            <Highlighter size={14} strokeWidth={1.85} aria-hidden="true" />
            <span>Mark</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onToggleArrange();
              setMenu('none');
            }}
            className="ghost-btn col-span-3 flex h-10 min-h-[40px] items-center justify-center gap-1.5 rounded-[14px] border-0 px-2 font-medium"
            style={{
              fontSize: 'var(--text-sm)',
              backgroundColor: arrangeMode ? 'var(--pen-blue-soft)' : 'transparent',
              color: arrangeMode ? 'var(--pen-blue)' : 'var(--ink)',
            }}
          >
            <ArrowUpDown size={14} strokeWidth={1.85} aria-hidden="true" />
            <span>{arrangeMode ? 'Done arranging' : 'Arrange blocks'}</span>
          </button>
        </div>
      )}

      {/* Main Liquid-Glass Floating Pill */}
      <div
        role="toolbar"
        aria-label={hasSelection ? 'Text style toolbar' : 'Editor toolbar'}
        className="glass-pill flex h-[54px] w-full items-center justify-between rounded-full px-2"
      >
        {!hasSelection ? (
          <div
            key="idle-bar"
            className="toolbar-morph flex w-full items-center justify-between gap-0.5"
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setMenu((prev) => (prev === 'style' ? 'none' : 'style'))}
              aria-label="Text styles"
              aria-expanded={menu === 'style'}
              className="ghost-btn flex h-10 min-h-[40px] flex-1 items-center justify-center rounded-full border-0 bg-transparent font-medium tracking-[-0.02em]"
              style={{
                backgroundColor: menu === 'style' ? 'var(--surface-hover)' : 'transparent',
                color: 'var(--ink)',
                fontSize: 'var(--text-base)',
              }}
            >
              Aa
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo"
              className="ghost-btn flex h-10 min-h-[40px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{
                color: 'var(--ink)',
                opacity: canUndo ? 1 : 0.34,
              }}
            >
              <Undo2 size={17} strokeWidth={1.85} aria-hidden="true" />
            </button>

            {onRedo && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onRedo}
                disabled={!canRedo}
                aria-label="Redo"
                className="ghost-btn flex h-10 min-h-[40px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
                style={{
                  color: 'var(--ink)',
                  opacity: canRedo ? 1 : 0.34,
                }}
              >
                <Redo2 size={17} strokeWidth={1.85} aria-hidden="true" />
              </button>
            )}

            <span aria-hidden="true" className="h-5 w-px flex-none" style={{ backgroundColor: 'var(--line)' }} />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setMenu((prev) => (prev === 'insert' ? 'none' : 'insert'))}
              aria-label="Insert"
              aria-expanded={menu === 'insert'}
              className="ghost-btn flex h-10 min-h-[40px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{
                backgroundColor: menu === 'insert' ? 'var(--surface-hover)' : 'transparent',
                color: 'var(--ink)',
              }}
            >
              <Plus size={20} strokeWidth={1.9} aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setMenu('none');
                onToggleDraw();
              }}
              aria-label="Draw"
              aria-pressed={drawOpen}
              className="ghost-btn flex h-10 min-h-[40px] flex-1 items-center justify-center rounded-full border-0"
              style={{
                backgroundColor: drawOpen ? 'var(--pen-blue-soft)' : 'transparent',
                color: 'var(--pen-blue)',
              }}
            >
              <svg width="24" height="15" viewBox="0 0 28 18" fill="none" aria-hidden="true">
                <path
                  d="M3 13.5C5.2 6.5 8 4 9.5 11.5C11 17 13.8 5.2 15.8 11.2C17.4 15.6 20 8.5 22 10.5C23.5 12 24.5 11 25.5 9.5"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <span aria-hidden="true" className="h-5 w-px flex-none" style={{ backgroundColor: 'var(--line)' }} />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleKeyboardToggle}
              aria-label={keyboardOpen ? 'Hide keyboard' : 'Show keyboard'}
              title={keyboardOpen ? 'Hide keyboard' : 'Show keyboard'}
              className="ghost-btn flex h-10 min-h-[40px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
            >
              <KeyboardToggleIcon open={keyboardOpen} />
            </button>
          </div>
        ) : (
          <div
            key="selection-bar"
            className="toolbar-morph no-scrollbar flex w-full items-center justify-between gap-0.5 overflow-x-auto"
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setMenu((prev) => (prev === 'style' ? 'none' : 'style'))}
              aria-label="Text styles"
              aria-expanded={menu === 'style'}
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0 bg-transparent font-medium tracking-[-0.02em]"
              style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)' }}
            >
              Aa
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onBlockType('todo')}
              aria-label="Checklist"
              aria-pressed={activeBlockType === 'todo'}
              title="Toggle checklist on selected lines"
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0"
              style={{
                backgroundColor:
                  activeBlockType === 'todo' ? 'var(--sage-soft)' : 'transparent',
                color: activeBlockType === 'todo' ? 'var(--sage)' : 'var(--ink)',
              }}
            >
              <CheckSquare size={16} strokeWidth={1.95} aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onBlockType('bullet')}
              aria-label="Bullet list"
              aria-pressed={activeBlockType === 'bullet'}
              title="Toggle bullet list on selected lines"
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0"
              style={{
                backgroundColor:
                  activeBlockType === 'bullet' ? 'var(--surface-hover)' : 'transparent',
                color: 'var(--ink)',
              }}
            >
              <List size={16} strokeWidth={1.95} aria-hidden="true" />
            </button>

            <span aria-hidden="true" className="h-4 w-px flex-none" style={{ backgroundColor: 'var(--line)' }} />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInlineFormat('bold')}
              aria-label="Bold"
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
            >
              <Bold size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInlineFormat('italic')}
              aria-label="Italic"
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
            >
              <Italic size={16} strokeWidth={2} aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInlineFormat('underline')}
              aria-label="Underline"
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
            >
              <Underline size={16} strokeWidth={1.95} aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInlineFormat('strike')}
              aria-label="Strikethrough"
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
            >
              <Strikethrough size={16} strokeWidth={1.95} aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setMenu('none');
                onToggleAnnotate();
              }}
              aria-label="Draw over text"
              aria-pressed={annotateOpen}
              className="ghost-btn flex h-10 min-h-[40px] min-w-[36px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: annotateOpen ? 'var(--pen-blue)' : 'var(--ink)' }}
            >
              <svg width="20" height="13" viewBox="0 0 28 18" fill="none" aria-hidden="true">
                <path
                  d="M3 13.5C5.2 6.5 8 4 9.5 11.5C11 17 13.8 5.2 15.8 11.2C17.4 15.6 20 8.5 22 10.5C23.5 12 24.5 11 25.5 9.5"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInlineFormat('code')}
              aria-label="Inline code"
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
            >
              <Code2 size={16} strokeWidth={1.9} aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInlineFormat('highlight')}
              aria-label="Highlight"
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--highlighter)',
                  color: 'var(--highlighter-text)',
                }}
              >
                <Highlighter size={14} strokeWidth={2.1} />
              </span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleKeyboardToggle}
              aria-label={keyboardOpen ? 'Hide keyboard' : 'Show keyboard'}
              title={keyboardOpen ? 'Hide keyboard' : 'Show keyboard'}
              className="ghost-btn flex h-10 min-h-[40px] min-w-[34px] flex-1 items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)' }}
            >
              <KeyboardToggleIcon open={keyboardOpen} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
