import type { BlockInkStroke } from '../../services/db';

/**
 * Lossless bidirectional converter between Notion-style editor blocks
 * and portable Markdown strings stored in JournalEntry.content.
 */

export type BlockType = 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'todo' | 'bullet' | 'quote' | 'divider';

export type CozyInkColor =
  | 'slate'
  | 'terracotta'
  | 'sage'
  | 'ocean'
  | 'plum'
  | 'amber';

export const COZY_INK_COLORS: readonly {
  id: CozyInkColor;
  label: string;
  cssVar: string;
}[] = [
  { id: 'slate', label: 'Slate', cssVar: 'var(--ink-slate)' },
  { id: 'terracotta', label: 'Terracotta', cssVar: 'var(--ink-terracotta)' },
  { id: 'sage', label: 'Sage', cssVar: 'var(--ink-sage)' },
  { id: 'ocean', label: 'Ocean', cssVar: 'var(--ink-ocean)' },
  { id: 'plum', label: 'Plum', cssVar: 'var(--ink-plum)' },
  { id: 'amber', label: 'Amber', cssVar: 'var(--ink-amber)' },
];

const COZY_COLOR_SET = new Set<string>(COZY_INK_COLORS.map((c) => c.id));

export function isCozyInkColor(value: string | null | undefined): value is CozyInkColor {
  return Boolean(value && COZY_COLOR_SET.has(value));
}

export interface EditorBlock {
  id: string;
  type: BlockType;
  html: string; // Safe inline HTML only: <strong>, <em>, <u>, <s>, <code>, <mark>, <span data-ink>, <br>
  checked?: boolean;
  strokes?: BlockInkStroke[]; // Text-anchored circles & highlights locked to this block
}

let blockCounter = 0;

export function createBlockId(): string {
  blockCounter += 1;
  return `blk-${Date.now().toString(36)}-${blockCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createEmptyBlock(type: BlockType = 'p'): EditorBlock {
  return {
    id: createBlockId(),
    type,
    html: '',
    checked: type === 'todo' ? false : undefined,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function unescapeHtml(html: string): string {
  return html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

/**
 * Converts plain inline Markdown (**bold**, *italic*, ==highlight==, ~~strike~~, `code`, <u>underline</u>)
 * into safe inline HTML for contentEditable rendering.
 */
export function inlineMarkdownToHtml(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/&lt;span data-ink="(slate|terracotta|sage|ocean|plum|amber)"&gt;([\s\S]*?)&lt;\/span&gt;/gi, (_m, color: string, inner: string) => {
      const safe = color.toLowerCase();
      return `<span data-ink="${safe}" class="ink-${safe}">${inner}</span>`;
    })
    .replace(/&lt;u&gt;([\s\S]*?)&lt;\/u&gt;/gi, '<u>$1</u>')
    .replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>')
    .replace(/==([^=\n]+)==/g, '<mark class="mark-highlight">$1</mark>')
    .replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
}

/**
 * Strips any unsafe tags or attributes, keeping only clean inline formatting.
 */
export function sanitizeInlineHtml(raw: string): string {
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') {
    return raw.replace(/<(?!\/?(strong|b|em|i|u|s|strike|del|code|mark|span|br)\b)[^>]*>/gi, '');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${raw}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  function cleanNode(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml((node.textContent ?? '').replace(/\u00a0/g, ' '));
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const inner = Array.from(el.childNodes).map(cleanNode).join('');

    if (tag === 'span') {
      const ink = el.getAttribute('data-ink')?.toLowerCase();
      if (isCozyInkColor(ink) && inner) {
        return `<span data-ink="${ink}" class="ink-${ink}">${inner}</span>`;
      }
      // Preserve inline styles created by Chrome/Safari execCommand (bold/italic/underline/strike)
      let wrapped = inner;
      if (wrapped) {
        const fw = el.style.fontWeight;
        const td = el.style.textDecorationLine || el.style.textDecoration || '';
        if (td.includes('line-through')) wrapped = `<s>${wrapped}</s>`;
        if (td.includes('underline')) wrapped = `<u>${wrapped}</u>`;
        if (el.style.fontStyle === 'italic') wrapped = `<em>${wrapped}</em>`;
        if (fw === 'bold' || fw === 'bolder' || Number(fw) >= 600) {
          wrapped = `<strong>${wrapped}</strong>`;
        }
      }
      return wrapped;
    }
    if (tag === 'strong' || tag === 'b') {
      return inner ? `<strong>${inner}</strong>` : '';
    }
    if (tag === 'em' || tag === 'i') {
      return inner ? `<em>${inner}</em>` : '';
    }
    if (tag === 'u') {
      return inner ? `<u>${inner}</u>` : '';
    }
    if (tag === 's' || tag === 'strike' || tag === 'del') {
      return inner ? `<s>${inner}</s>` : '';
    }
    if (tag === 'code') {
      return inner ? `<code class="inline-code">${inner}</code>` : '';
    }
    if (tag === 'mark') {
      return inner ? `<mark class="mark-highlight">${inner}</mark>` : '';
    }
    if (tag === 'br') {
      return '';
    }
    return inner;
  }

  return Array.from(root.childNodes).map(cleanNode).join('');
}

/**
 * Converts safe inline HTML back into portable Markdown.
 */
export function inlineHtmlToMarkdown(raw: string): string {
  const clean = sanitizeInlineHtml(raw);
  const converted = clean
    .replace(
      /<span data-ink="(slate|terracotta|sage|ocean|plum|amber)"[^>]*>([\s\S]*?)<\/span>/gi,
      (_m, color: string, inner: string) => `<span data-ink="${color.toLowerCase()}">${inner}</span>`,
    )
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, '==$1==')
    .replace(/<(?:s|strike|del)>([\s\S]*?)<\/(?:s|strike|del)>/gi, '~~$1~~')
    .replace(/<(?:strong|b)>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**')
    .replace(/<(?:em|i)>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*');
  return unescapeHtml(converted);
}

/**
 * Parses a stored Markdown string into an array of structured Notion blocks.
 */
export function markdownToBlocks(markdown: string): EditorBlock[] {
  if (!markdown || markdown.trim().length === 0) {
    return [createEmptyBlock('p')];
  }

  const lines = markdown.split('\n');
  const blocks: EditorBlock[] = lines.map((line) => {
    const trimmed = line.trim();

    if (/^---+$/.test(trimmed)) {
      return { id: createBlockId(), type: 'divider', html: '' };
    }

    const hMatch = /^(#{1,4})\s+(.*)$/.exec(line);
    if (hMatch) {
      const level = (hMatch[1] ?? '#').length as 1 | 2 | 3 | 4;
      return {
        id: createBlockId(),
        type: `h${level}` as BlockType,
        html: inlineMarkdownToHtml(hMatch[2] ?? ''),
      };
    }

    const todoMatch = /^-\s+\[([ xX])\]\s*(.*)$/.exec(line);
    if (todoMatch) {
      return {
        id: createBlockId(),
        type: 'todo',
        checked: (todoMatch[1] ?? ' ').toLowerCase() === 'x',
        html: inlineMarkdownToHtml(todoMatch[2] ?? ''),
      };
    }

    const bulletMatch = /^-\s+(.*)$/.exec(line);
    if (bulletMatch) {
      return {
        id: createBlockId(),
        type: 'bullet',
        html: inlineMarkdownToHtml(bulletMatch[1] ?? ''),
      };
    }

    const quoteMatch = /^>\s+(.*)$/.exec(line);
    if (quoteMatch) {
      return {
        id: createBlockId(),
        type: 'quote',
        html: inlineMarkdownToHtml(quoteMatch[1] ?? ''),
      };
    }

    return {
      id: createBlockId(),
      type: 'p',
      html: inlineMarkdownToHtml(line),
    };
  });

  return blocks.length > 0 ? blocks : [createEmptyBlock('p')];
}

/**
 * Serializes structured Notion blocks back into clean, portable Markdown.
 */
export function blocksToMarkdown(blocks: readonly EditorBlock[]): string {
  const lines = blocks.map((block) => {
    if (block.type === 'divider') return '---';
    const md = inlineHtmlToMarkdown(block.html);
    if (block.type === 'h1') return `# ${md}`;
    if (block.type === 'h2') return `## ${md}`;
    if (block.type === 'h3') return `### ${md}`;
    if (block.type === 'h4') return `#### ${md}`;
    if (block.type === 'todo') return `- [${block.checked ? 'x' : ' '}] ${md}`;
    if (block.type === 'bullet') return `- ${md}`;
    if (block.type === 'quote') return `> ${md}`;
    return md;
  });

  // Trim trailing all-empty document to pure empty string (never save empty rows).
  const joined = lines.join('\n');
  if (joined.replace(/\s+/g, '').length === 0) return '';
  return joined;
}

/**
 * Detects Notion-style markdown prefix shortcuts at the start of a line
 * (e.g. "# ", "## ", "[] ", "- [ ] ", "- ", "* ", "> ", "---").
 *
 * Works on BOTH empty lines AND existing non-empty lines when the caret is
 * right after the prefix space (so you can click at the start of any line and
 * type "[] ", "- ", "> ", or "# " to convert it immediately). When `caretOffset`
 * is provided and does not match the prefix end, returns null so typing Space
 * in the middle or end of a line never rewrites the DOM or jumps the cursor.
 */
export function detectBlockShortcut(
  plainText: string,
  caretOffset?: number,
): {
  type: BlockType;
  remainder: string;
  prefixLength: number;
} | null {
  if (plainText === '---') {
    if (caretOffset !== undefined && caretOffset !== 3) return null;
    return { type: 'divider', remainder: '', prefixLength: 3 };
  }

  const matches: readonly { regex: RegExp; type: BlockType }[] = [
    { regex: /^(####\s)(.*)$/, type: 'h4' },
    { regex: /^(###\s)(.*)$/, type: 'h3' },
    { regex: /^(##\s)(.*)$/, type: 'h2' },
    { regex: /^(#\s)(.*)$/, type: 'h1' },
    { regex: /^((?:\[\s?\]|-\s\[\s?\])\s)(.*)$/, type: 'todo' },
    { regex: /^([-*]\s)(.*)$/, type: 'bullet' },
    { regex: /^(>\s)(.*)$/, type: 'quote' },
  ];

  for (const { regex, type } of matches) {
    const match = regex.exec(plainText);
    if (!match) continue;
    const prefix = match[1] ?? '';
    const remainder = match[2] ?? '';
    const prefixLength = prefix.length;

    // On non-empty lines, strictly require caret right after the prefix so
    // pressing Space anywhere else never triggers conversion or jumps cursor.
    if (remainder.length > 0 && caretOffset !== undefined && caretOffset !== prefixLength) {
      return null;
    }
    if (remainder.length === 0 && caretOffset !== undefined && caretOffset !== prefixLength) {
      return null;
    }

    return { type, remainder, prefixLength };
  }

  return null;
}
