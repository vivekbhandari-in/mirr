/**
 * Pure, dependency-free Markdown formatting helpers for MIRR's editor.
 * Keeps entries stored as clean, portable Markdown strings.
 */

export interface TextSelection {
  start: number;
  end: number;
}

export interface FormatResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

export type HeadingLevel = 1 | 2 | 3 | 4;

/**
 * Wraps the current selection with prefix/suffix (or toggles it off if already wrapped).
 */
export function toggleWrap(
  text: string,
  selection: TextSelection,
  wrapper: string,
): FormatResult {
  const { start, end } = selection;
  const selected = text.slice(start, end);
  const wLen = wrapper.length;

  const before = text.slice(Math.max(0, start - wLen), start);
  const after = text.slice(end, end + wLen);

  // Toggle off if selection is already surrounded by wrapper
  if (before === wrapper && after === wrapper) {
    const nextValue =
      text.slice(0, start - wLen) + selected + text.slice(end + wLen);
    return {
      value: nextValue,
      selectionStart: start - wLen,
      selectionEnd: end - wLen,
    };
  }

  // Toggle off if wrapper is inside selection
  if (
    selected.length >= wLen * 2 &&
    selected.startsWith(wrapper) &&
    selected.endsWith(wrapper)
  ) {
    const inner = selected.slice(wLen, selected.length - wLen);
    const nextValue = text.slice(0, start) + inner + text.slice(end);
    return {
      value: nextValue,
      selectionStart: start,
      selectionEnd: start + inner.length,
    };
  }

  const nextValue = text.slice(0, start) + wrapper + selected + wrapper + text.slice(end);
  return {
    value: nextValue,
    selectionStart: start + wLen,
    selectionEnd: end + wLen,
  };
}

/**
 * Applies or toggles a line prefix (H1–H4, checkbox, bullet, quote) on the current line.
 */
export function toggleLinePrefix(
  text: string,
  cursor: number,
  prefix: string,
): FormatResult {
  const lineStart = text.lastIndexOf('\n', cursor - 1) + 1;
  const nextNewline = text.indexOf('\n', cursor);
  const lineEnd = nextNewline === -1 ? text.length : nextNewline;
  const line = text.slice(lineStart, lineEnd);

  // If line already starts with this exact prefix, remove it (toggle off).
  if (line.startsWith(prefix)) {
    const updatedLine = line.slice(prefix.length);
    const nextValue = text.slice(0, lineStart) + updatedLine + text.slice(lineEnd);
    const nextCursor = Math.max(lineStart, cursor - prefix.length);
    return { value: nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  // Strip any existing heading/list/quote prefix before applying the new one.
  const stripped = line.replace(/^(#{1,4}\s+|-\s+\[[ xX]\]\s+|-\s+|>\s+)/, '');
  const delta = prefix.length - (line.length - stripped.length);
  const nextValue = text.slice(0, lineStart) + prefix + stripped + text.slice(lineEnd);
  const nextCursor = Math.max(lineStart + prefix.length, cursor + delta);

  return { value: nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
}

export function applyHeading(
  text: string,
  cursor: number,
  level: HeadingLevel,
): FormatResult {
  return toggleLinePrefix(text, cursor, `${'#'.repeat(level)} `);
}

export function insertDivider(text: string, selection: TextSelection): FormatResult {
  const { start, end } = selection;
  const before = text.slice(0, start);
  const after = text.slice(end);
  const needLeadingNewline = before.length > 0 && !before.endsWith('\n');
  const snippet = `${needLeadingNewline ? '\n\n' : '\n'}---\n\n`;
  const nextValue = before + snippet + after;
  const nextCursor = before.length + snippet.length;
  return { value: nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
}

/**
 * Toggles a specific checkbox line (0-based line index in raw text) between [ ] and [x].
 */
export function toggleCheckboxLine(text: string, lineIndex: number): string {
  const lines = text.split('\n');
  const line = lines[lineIndex];
  if (line === undefined) return text;

  if (/^-\s+\[\s\]\s*/.test(line)) {
    lines[lineIndex] = line.replace(/^-\s+\[\s\]/, '- [x]');
  } else if (/^-\s+\[[xX]\]\s*/.test(line)) {
    lines[lineIndex] = line.replace(/^-\s+\[[xX]\]/, '- [ ]');
  }
  return lines.join('\n');
}

/**
 * Smart Enter continuation for checkboxes, bullets, and quotes.
 * Returns null if normal newline behavior should run.
 */
export function handleSmartEnter(
  text: string,
  selection: TextSelection,
): FormatResult | null {
  if (selection.start !== selection.end) return null;
  const cursor = selection.start;
  const lineStart = text.lastIndexOf('\n', cursor - 1) + 1;
  const lineBeforeCursor = text.slice(lineStart, cursor);

  const checkboxMatch = /^-\s+\[[ xX]\]\s+(.*)$/.exec(lineBeforeCursor);
  if (checkboxMatch) {
    if ((checkboxMatch[1] ?? '').trim().length === 0) {
      // Exit list on empty checkbox line
      const nextValue = text.slice(0, lineStart) + text.slice(cursor);
      return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insert = '\n- [ ] ';
    const nextValue = text.slice(0, cursor) + insert + text.slice(cursor);
    const nextCursor = cursor + insert.length;
    return { value: nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  const bulletMatch = /^-\s+(.*)$/.exec(lineBeforeCursor);
  if (bulletMatch) {
    if ((bulletMatch[1] ?? '').trim().length === 0) {
      const nextValue = text.slice(0, lineStart) + text.slice(cursor);
      return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insert = '\n- ';
    const nextValue = text.slice(0, cursor) + insert + text.slice(cursor);
    const nextCursor = cursor + insert.length;
    return { value: nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  const quoteMatch = /^>\s+(.*)$/.exec(lineBeforeCursor);
  if (quoteMatch) {
    if ((quoteMatch[1] ?? '').trim().length === 0) {
      const nextValue = text.slice(0, lineStart) + text.slice(cursor);
      return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insert = '\n> ';
    const nextValue = text.slice(0, cursor) + insert + text.slice(cursor);
    const nextCursor = cursor + insert.length;
    return { value: nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  return null;
}

/**
 * Strips raw Markdown tokens for calm plain-text previews in cards/lists.
 */
export function stripMarkdownForPreview(text: string): string {
  return text
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/^-\s+\[[xX]\]\s+/gm, '✓ ')
    .replace(/^-\s+\[\s\]\s+/gm, '○ ')
    .replace(/^-\s+/gm, '• ')
    .replace(/^>\s+/gm, '')
    .replace(/^---+$/gm, '')
    .replace(/<\/?span[^>]*>/gi, '')
    .replace(/<\/?u>/gi, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/==(.+?)==/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
