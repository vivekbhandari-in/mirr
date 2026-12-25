import { Mark, mergeAttributes } from '@tiptap/core';
import { isCozyInkColor, type CozyInkColor } from './notionBlocks';

export interface CozyInkOptions {
  HTMLAttributes: Record<string, string>;
}

/**
 * Custom Tiptap Mark for MIRR's cozy muted ink colors
 * (`slate`, `terracotta`, `sage`, `ocean`, `plum`, `amber`).
 */
export const CozyInk = Mark.create<CozyInkOptions>({
  name: 'cozyInk',

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => {
          const val = element.getAttribute('data-ink')?.toLowerCase();
          return isCozyInkColor(val) ? val : null;
        },
        renderHTML: (attributes) => {
          const color = attributes.color as CozyInkColor | null;
          if (!color || !isCozyInkColor(color)) return {};
          return {
            'data-ink': color,
            class: `ink-${color}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-ink]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },
});
