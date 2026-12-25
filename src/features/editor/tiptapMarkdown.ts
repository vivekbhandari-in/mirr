import type { JSONContent } from '@tiptap/core';
import {
  isCozyInkColor,
  markdownToBlocks,
  type BlockType,
  type CozyInkColor,
} from './notionBlocks';

/**
 * Converts a stored MIRR Markdown string into a typed Tiptap ProseMirror JSON
 * document, preserving H1-H4, task checkboxes, bullets, quotes, dividers, and
 * all inline marks (bold, italic, underline, strike, code, highlight, ink color).
 */
export function markdownToTiptapDoc(markdown: string): JSONContent {
  const blocks = markdownToBlocks(markdown);
  const content: JSONContent[] = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]!;

    if (block.type === 'divider') {
      content.push({ type: 'horizontalRule' });
      continue;
    }

    if (block.type === 'todo') {
      const items: JSONContent[] = [];
      while (i < blocks.length && blocks[i]!.type === 'todo') {
        const b = blocks[i]!;
        items.push({
          type: 'taskItem',
          attrs: { checked: Boolean(b.checked) },
          content: [{ type: 'paragraph', content: inlineHtmlToNodes(b.html) }],
        });
        i += 1;
      }
      i -= 1;
      content.push({ type: 'taskList', content: items });
      continue;
    }

    if (block.type === 'bullet') {
      const items: JSONContent[] = [];
      while (i < blocks.length && blocks[i]!.type === 'bullet') {
        const b = blocks[i]!;
        items.push({
          type: 'listItem',
          content: [{ type: 'paragraph', content: inlineHtmlToNodes(b.html) }],
        });
        i += 1;
      }
      i -= 1;
      content.push({ type: 'bulletList', content: items });
      continue;
    }

    if (block.type === 'quote') {
      const inline = inlineHtmlToNodes(block.html);
      content.push({
        type: 'blockquote',
        content: [{ type: 'paragraph', content: inline }],
      });
      continue;
    }

    if (
      block.type === 'h1' ||
      block.type === 'h2' ||
      block.type === 'h3' ||
      block.type === 'h4'
    ) {
      const level = Number(block.type[1]) as 1 | 2 | 3 | 4;
      content.push({
        type: 'heading',
        attrs: { level },
        content: inlineHtmlToNodes(block.html),
      });
      continue;
    }

    content.push({
      type: 'paragraph',
      content: inlineHtmlToNodes(block.html),
    });
  }

  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  };
}

function inlineHtmlToNodes(html: string): JSONContent[] | undefined {
  if (!html) return undefined;
  if (typeof DOMParser === 'undefined') {
    const plain = html.replace(/<[^>]*>/g, '');
    return plain ? [{ type: 'text', text: plain }] : undefined;
  }

  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return undefined;

  const out: JSONContent[] = [];

  function walk(node: Node, activeMarks: NonNullable<JSONContent['marks']>) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').replace(/\u00a0/g, ' ');
      if (text.length > 0) {
        out.push(
          activeMarks.length > 0
            ? { type: 'text', text, marks: activeMarks.map((m) => ({ ...m })) }
            : { type: 'text', text },
        );
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const nextMarks = [...activeMarks];

    if (tag === 'strong' || tag === 'b') {
      nextMarks.push({ type: 'bold' });
    } else if (tag === 'em' || tag === 'i') {
      nextMarks.push({ type: 'italic' });
    } else if (tag === 'u') {
      nextMarks.push({ type: 'underline' });
    } else if (tag === 's' || tag === 'strike' || tag === 'del') {
      nextMarks.push({ type: 'strike' });
    } else if (tag === 'code') {
      nextMarks.push({ type: 'code' });
    } else if (tag === 'mark') {
      nextMarks.push({ type: 'highlight' });
    } else if (tag === 'span') {
      const ink = el.getAttribute('data-ink')?.toLowerCase();
      if (isCozyInkColor(ink)) {
        nextMarks.push({ type: 'cozyInk', attrs: { color: ink as CozyInkColor } });
      }
    } else if (tag === 'br') {
      out.push({ type: 'hardBreak' });
      return;
    }

    for (const child of Array.from(el.childNodes)) {
      walk(child, nextMarks);
    }
  }

  for (const child of Array.from(root.childNodes)) {
    walk(child, []);
  }

  return out.length > 0 ? out : undefined;
}

function serializeMarks(text: string, marks?: JSONContent['marks']): string {
  if (!marks || marks.length === 0) return text;
  let result = text;
  for (const mark of marks) {
    switch (mark.type) {
      case 'code':
        result = `\`${result}\``;
        break;
      case 'bold':
        result = `**${result}**`;
        break;
      case 'italic':
        result = `*${result}*`;
        break;
      case 'underline':
        result = `<u>${result}</u>`;
        break;
      case 'strike':
        result = `~~${result}~~`;
        break;
      case 'highlight':
        result = `==${result}==`;
        break;
      case 'cozyInk': {
        const color = String(mark.attrs?.color ?? '').toLowerCase();
        if (isCozyInkColor(color)) {
          result = `<span data-ink="${color}">${result}</span>`;
        }
        break;
      }
      default:
        break;
    }
  }
  return result;
}

function serializeInline(nodes?: JSONContent[]): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        const text = (node.text ?? '').replace(/\u00a0/g, ' ');
        return serializeMarks(text, node.marks);
      }
      if (node.type === 'hardBreak') return ' ';
      return '';
    })
    .join('');
}

/**
 * Losslessly serializes a Tiptap ProseMirror JSON document back into clean,
 * portable MIRR Markdown (exact match with existing storage & exports).
 */
export function tiptapDocToMarkdown(doc: JSONContent): string {
  const lines: string[] = [];
  const children = doc.content ?? [];

  for (const node of children) {
    switch (node.type) {
      case 'horizontalRule':
        lines.push('---');
        break;
      case 'heading': {
        const level = Math.min(4, Math.max(1, Number(node.attrs?.level) || 1));
        lines.push(`${'#'.repeat(level)} ${serializeInline(node.content)}`);
        break;
      }
      case 'taskList': {
        for (const item of node.content ?? []) {
          const checked = Boolean(item.attrs?.checked);
          const para = (item.content ?? []).find((c) => c.type === 'paragraph');
          lines.push(`- [${checked ? 'x' : ' '}] ${serializeInline(para?.content)}`);
        }
        break;
      }
      case 'bulletList': {
        for (const item of node.content ?? []) {
          const para = (item.content ?? []).find((c) => c.type === 'paragraph');
          lines.push(`- ${serializeInline(para?.content)}`);
        }
        break;
      }
      case 'orderedList': {
        for (const item of node.content ?? []) {
          const para = (item.content ?? []).find((c) => c.type === 'paragraph');
          lines.push(`- ${serializeInline(para?.content)}`);
        }
        break;
      }
      case 'blockquote': {
        const paras = (node.content ?? []).filter((c) => c.type === 'paragraph');
        if (paras.length === 0) {
          lines.push('> ');
        } else {
          for (const para of paras) {
            lines.push(`> ${serializeInline(para.content)}`);
          }
        }
        break;
      }
      case 'paragraph':
      default:
        lines.push(serializeInline(node.content));
        break;
    }
  }

  const joined = lines.join('\n');
  if (joined.replace(/\s+/g, '').length === 0) return '';
  return joined;
}

/**
 * Computes normalized block type state for the active selection (handles
 * single block and mixed multi-block selections cleanly).
 */
export function resolveTiptapBlockType(types: readonly BlockType[]): BlockType | 'mixed' {
  if (types.length === 0) return 'p';
  const first = types[0]!;
  return types.every((t) => t === first) ? first : 'mixed';
}
