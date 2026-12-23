import { Plus, X } from 'lucide-react';
import { useState } from 'react';

const PRESET_TAGS = ['Work', 'Health', 'Ideas', 'Life'] as const;

const TAG_DOT_COLORS: Record<string, string> = {
  Work: '#3457a8',
  Health: '#3f9177',
  Ideas: '#c4b82a',
  Life: '#7f8582',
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
          className="editor-mode-enter flex flex-wrap items-center gap-1.5 rounded-[16px] border p-2"
          style={{
            borderColor: 'var(--line)',
            backgroundColor: 'var(--card-subtle)',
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
              className="h-9 w-24 rounded-full border px-3 outline-none"
              style={{
                borderColor: 'var(--line)',
                backgroundColor: 'var(--card)',
                fontSize: 'var(--text-sm)',
              }}
            />
          </form>
        </div>
      )}
    </div>
  );
}
