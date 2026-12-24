import { Plus, X } from 'lucide-react';
import { useState } from 'react';

const PRESET_TAGS = ['Work', 'Health', 'Ideas', 'Life'] as const;

const TAG_DOT_COLORS: Record<string, string> = {
  Work: 'var(--pen-blue)',
  Health: 'var(--sage)',
  Ideas: 'var(--ink-amber)',
  Life: 'var(--ink-slate)',
};

interface TagBarProps {
  tags: readonly string[];
  onChange: (nextTags: string[]) => void;
}

export function TagBar({ tags, onChange }: TagBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [customTag, setCustomTag] = useState('');

  const toggleTag = (tag: string) => {
    if (tags.includes(tag)) {
      onChange(tags.filter((t) => t !== tag));
    } else {
      onChange([...tags, tag]);
    }
  };

  const addCustomTag = () => {
    const cleaned = customTag.trim().slice(0, 16);
    if (!cleaned) return;
    if (!tags.includes(cleaned)) {
      onChange([...tags, cleaned]);
    }
    setCustomTag('');
    setPickerOpen(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Entry tags">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => toggleTag(tag)}
            aria-label={`Remove tag ${tag}`}
            className="tag-chip flex h-8 min-h-[32px] min-w-0 items-center gap-1.5 rounded-full px-3"
            style={{ fontSize: 'var(--text-sm)' }}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: TAG_DOT_COLORS[tag] ?? 'var(--sage)' }}
            />
            <span style={{ color: 'var(--ink)' }}>{tag}</span>
            <X size={12} strokeWidth={1.8} aria-hidden="true" />
          </button>
        ))}

        <button
          type="button"
          onClick={() => setPickerOpen((prev) => !prev)}
          aria-expanded={pickerOpen}
          aria-label="Add tag"
          className="tag-chip ghost-btn flex h-8 min-h-[32px] w-8 min-w-[32px] items-center justify-center rounded-full"
        >
          <Plus size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      {pickerOpen && (
        <div
          className="heading-popover flex flex-wrap items-center gap-1.5 rounded-[18px] border p-2"
          style={{
            borderColor: 'var(--glass-border)',
            backgroundColor: 'var(--card-subtle)',
            boxShadow: 'var(--shadow-soft)',
          }}
        >
          {PRESET_TAGS.map((tag) => {
            const active = tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                data-active={active}
                aria-pressed={active}
                onClick={() => toggleTag(tag)}
                className="tag-chip flex h-9 min-h-[36px] min-w-0 items-center gap-1.5 rounded-full px-3"
                style={{ fontSize: 'var(--text-sm)' }}
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: TAG_DOT_COLORS[tag] ?? 'var(--sage)' }}
                />
                <span>{tag}</span>
              </button>
            );
          })}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              addCustomTag();
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              value={customTag}
              onChange={(event) => setCustomTag(event.target.value)}
              placeholder="Custom…"
              aria-label="Custom tag name"
              maxLength={16}
              className="field-control h-9 w-24 rounded-full px-3"
              style={{ fontSize: 'var(--text-sm)' }}
            />
            {customTag.trim().length > 0 && (
              <button
                type="submit"
                aria-label="Add custom tag"
                className="primary-pill-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full"
              >
                <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
