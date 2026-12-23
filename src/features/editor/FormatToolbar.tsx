import {
  Bold,
  CheckSquare,
  Heading,
  Highlighter,
  Italic,
  List,
  Minus,
  Quote,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HeadingLevel } from './markdownFormat';

interface FormatToolbarProps {
  onHeading: (level: HeadingLevel) => void;
  onBold: () => void;
  onItalic: () => void;
  onHighlight: () => void;
  onCheckbox: () => void;
  onBullet: () => void;
  onQuote: () => void;
  onDivider: () => void;
}

const HEADING_OPTIONS: readonly { level: HeadingLevel; label: string; weight: number }[] = [
  { level: 1, label: 'H1', weight: 700 },
  { level: 2, label: 'H2', weight: 600 },
  { level: 3, label: 'H3', weight: 600 },
  { level: 4, label: 'H4', weight: 500 },
];

export function FormatToolbar({
  onHeading,
  onBold,
  onItalic,
  onHighlight,
  onCheckbox,
  onBullet,
  onQuote,
  onDivider,
}: FormatToolbarProps) {
  const [headingsOpen, setHeadingsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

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

  return (
    <div
      ref={popoverRef}
      role="toolbar"
      aria-label="Text formatting"
      className="relative flex flex-none items-center gap-1 rounded-[18px] border px-1.5 py-1"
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
        aria-haspopup="true"
        className={`${headingsOpen ? '' : 'ghost-btn'} flex h-11 min-h-[44px] w-11 min-w-[44px] flex-none items-center justify-center rounded-[12px] border-0`}
        style={{
          backgroundColor: headingsOpen ? 'var(--ink)' : 'transparent',
          color: headingsOpen ? 'var(--card)' : 'var(--ink)',
        }}
      >
        <Heading size={17} strokeWidth={1.8} aria-hidden="true" />
      </button>

      <span
        aria-hidden="true"
        className="mx-0.5 h-5 w-px flex-none"
        style={{ backgroundColor: 'var(--line)' }}
      />

      <div className="no-scrollbar flex flex-1 items-center gap-0.5 overflow-x-auto">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onBold}
          aria-label="Bold"
          title="Bold (Ctrl+B)"
          className="ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] flex-none items-center justify-center rounded-[12px] border-0 bg-transparent"
          style={{ color: 'var(--ink)' }}
        >
          <Bold size={17} strokeWidth={2} aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onItalic}
          aria-label="Italic"
          title="Italic (Ctrl+I)"
          className="ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] flex-none items-center justify-center rounded-[12px] border-0 bg-transparent"
          style={{ color: 'var(--ink)' }}
        >
          <Italic size={17} strokeWidth={1.8} aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onHighlight}
          aria-label="Highlight"
          title="Highlight text"
          className="flex h-11 min-h-[44px] w-11 min-w-[44px] flex-none items-center justify-center rounded-[12px] border-0"
          style={{
            backgroundColor: 'var(--highlighter)',
            color: 'var(--highlighter-text)',
          }}
        >
          <Highlighter size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onCheckbox}
          aria-label="Checkbox"
          title="Checkbox"
          className="ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] flex-none items-center justify-center rounded-[12px] border-0 bg-transparent"
          style={{ color: 'var(--ink)' }}
        >
          <CheckSquare size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onBullet}
          aria-label="Bullet list"
          title="Bullet list"
          className="ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] flex-none items-center justify-center rounded-[12px] border-0 bg-transparent"
          style={{ color: 'var(--ink)' }}
        >
          <List size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onQuote}
          aria-label="Quote"
          title="Quote"
          className="ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] flex-none items-center justify-center rounded-[12px] border-0 bg-transparent"
          style={{ color: 'var(--ink)' }}
        >
          <Quote size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onDivider}
          aria-label="Divider line"
          title="Divider line"
          className="ghost-btn flex h-11 min-h-[44px] w-11 min-w-[44px] flex-none items-center justify-center rounded-[12px] border-0 bg-transparent"
          style={{ color: 'var(--ink)' }}
        >
          <Minus size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {headingsOpen && (
        <div
          role="menu"
          aria-label="Heading levels"
          className="heading-popover paper-card absolute top-[calc(100%+6px)] left-0 z-20 flex items-center gap-1 rounded-[16px] p-1.5"
        >
          {HEADING_OPTIONS.map((item) => (
            <button
              key={item.level}
              type="button"
              role="menuitem"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onHeading(item.level);
                setHeadingsOpen(false);
              }}
              aria-label={`Heading ${item.level}`}
              className="ghost-btn flex h-11 min-h-[44px] min-w-[48px] items-center justify-center rounded-[12px] border-0 bg-transparent px-3"
              style={{
                fontSize: 'var(--text-sm)',
                fontWeight: item.weight,
                color: 'var(--ink)',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
