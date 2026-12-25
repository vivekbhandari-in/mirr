import { describe, expect, it } from 'vitest';
import {
  blocksToMarkdown,
  detectBlockShortcut,
  markdownToBlocks,
  sanitizeInlineHtml,
} from './notionBlocks';

describe('notionBlocks converter', () => {
  it('round-trips H1-H4, todo checkboxes, bullets, quotes, dividers, and inline styles losslessly', () => {
    const md = [
      '# Main Title',
      '## Section',
      '### Sub',
      '#### Label',
      'Normal **bold** and *italic* and ==highlight== and <u>under</u> and ~~strike~~ and `code` and <span data-ink="terracotta">warm</span> text',
      '- [ ] Buy milk',
      '- [x] Morning walk',
      '- Bullet item',
      '> Quiet quote',
      '---',
    ].join('\n');

    const blocks = markdownToBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual([
      'h1',
      'h2',
      'h3',
      'h4',
      'p',
      'todo',
      'todo',
      'bullet',
      'quote',
      'divider',
    ]);
    expect(blocks[5]?.checked).toBe(false);
    expect(blocks[6]?.checked).toBe(true);
    expect(blocks[4]?.html).toContain('<strong>bold</strong>');
    expect(blocks[4]?.html).toContain('<em>italic</em>');
    expect(blocks[4]?.html).toContain('<mark class="mark-highlight">highlight</mark>');
    expect(blocks[4]?.html).toContain('<u>under</u>');
    expect(blocks[4]?.html).toContain('<s>strike</s>');
    expect(blocks[4]?.html).toContain('<code class="inline-code">code</code>');
    expect(blocks[4]?.html).toContain('<span data-ink="terracotta" class="ink-terracotta">warm</span>');

    expect(blocksToMarkdown(blocks)).toBe(md);
  });

  it('detects Notion markdown shortcuts cleanly', () => {
    expect(detectBlockShortcut('# ')?.type).toBe('h1');
    expect(detectBlockShortcut('## ')?.type).toBe('h2');
    expect(detectBlockShortcut('### ')?.type).toBe('h3');
    expect(detectBlockShortcut('#### ')?.type).toBe('h4');
    expect(detectBlockShortcut('[] ')?.type).toBe('todo');
    expect(detectBlockShortcut('- [ ] ')?.type).toBe('todo');
    expect(detectBlockShortcut('- ')?.type).toBe('bullet');
    expect(detectBlockShortcut('> ')?.type).toBe('quote');
    expect(detectBlockShortcut('---')?.type).toBe('divider');
    expect(detectBlockShortcut('regular text')).toBeNull();
  });

  it('only triggers shortcuts at exact prefix end, including on non-empty lines', () => {
    expect(detectBlockShortcut('# Title', 2)).toEqual({
      type: 'h1',
      remainder: 'Title',
      prefixLength: 2,
    });
    expect(detectBlockShortcut('## Section', 3)).toEqual({
      type: 'h2',
      remainder: 'Section',
      prefixLength: 3,
    });
    expect(detectBlockShortcut('[] Buy milk', 3)).toEqual({
      type: 'todo',
      remainder: 'Buy milk',
      prefixLength: 3,
    });
    expect(detectBlockShortcut('- [ ] Walk dog', 6)).toEqual({
      type: 'todo',
      remainder: 'Walk dog',
      prefixLength: 6,
    });
    expect(detectBlockShortcut('- Item', 2)).toEqual({
      type: 'bullet',
      remainder: 'Item',
      prefixLength: 2,
    });
    expect(detectBlockShortcut('> Quote', 2)).toEqual({
      type: 'quote',
      remainder: 'Quote',
      prefixLength: 2,
    });
    // Pressing Space in the middle or end of a line must NEVER re-trigger
    expect(detectBlockShortcut('# hello world', 8)).toBeNull();
    expect(detectBlockShortcut('# hello world', 13)).toBeNull();
    expect(detectBlockShortcut('[] Buy milk', 7)).toBeNull();
    expect(detectBlockShortcut('- Item one', 8)).toBeNull();
    expect(detectBlockShortcut('hello world', 5)).toBeNull();
  });

  it('sanitizes unsafe HTML while preserving safe inline formatting', () => {
    const dirty =
      '<script>alert(1)</script><b onclick="x()">Hi</b> <mark>glow</mark> <u>line</u> <s>old</s> <code>fn()</code> <span data-ink="sage">leaf</span> <span data-ink="evil">bad</span>';
    const clean = sanitizeInlineHtml(dirty);
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('<strong>Hi</strong>');
    expect(clean).toContain('<mark class="mark-highlight">glow</mark>');
    expect(clean).toContain('<u>line</u>');
    expect(clean).toContain('<s>old</s>');
    expect(clean).toContain('<code class="inline-code">fn()</code>');
    expect(clean).toContain('<span data-ink="sage" class="ink-sage">leaf</span>');
    expect(clean).not.toContain('evil');
  });

  it('preserves Chrome/Safari inline style formatting spans during sanitization', () => {
    const styled =
      '<span style="font-weight: 700;">Bold</span> <span style="font-style: italic;">Ital</span> <span style="text-decoration: underline line-through;">Both</span>';
    const clean = sanitizeInlineHtml(styled);
    expect(clean).toContain('<strong>Bold</strong>');
    expect(clean).toContain('<em>Ital</em>');
    expect(clean).toContain('<u><s>Both</s></u>');
  });

  it('normalizes non-breaking spaces to ASCII spaces during sanitization', () => {
    expect(sanitizeInlineHtml('hello\u00a0world&nbsp;!')).toBe('hello world !');
  });

  it('serializes blank block document to empty string so empty rows are never stored', () => {
    const blocks = markdownToBlocks('');
    expect(blocksToMarkdown(blocks)).toBe('');
  });
});
