import { describe, expect, it } from 'vitest';
import {
  applyHeading,
  handleSmartEnter,
  insertDivider,
  stripMarkdownForPreview,
  toggleCheckboxLine,
  toggleLinePrefix,
  toggleWrap,
} from './markdownFormat';

describe('markdownFormat helpers', () => {
  it('toggles H1-H4 headings and replaces existing heading prefixes cleanly', () => {
    const h1 = applyHeading('Hello', 5, 1);
    expect(h1.value).toBe('# Hello');

    const h3 = applyHeading(h1.value, 7, 3);
    expect(h3.value).toBe('### Hello');

    const off = applyHeading(h3.value, 9, 3);
    expect(off.value).toBe('Hello');
  });

  it('wraps and unwraps bold and italic selections', () => {
    const bold = toggleWrap('calm day', { start: 0, end: 4 }, '**');
    expect(bold.value).toBe('**calm** day');

    const unbold = toggleWrap(bold.value, { start: 2, end: 6 }, '**');
    expect(unbold.value).toBe('calm day');

    const italic = toggleWrap('quiet', { start: 0, end: 5 }, '*');
    expect(italic.value).toBe('*quiet*');
  });

  it('toggles checkboxes, bullets, quotes, and inserts dividers', () => {
    const chk = toggleLinePrefix('Read a chapter', 4, '- [ ] ');
    expect(chk.value).toBe('- [ ] Read a chapter');

    const done = toggleCheckboxLine(chk.value, 0);
    expect(done).toBe('- [x] Read a chapter');

    const undone = toggleCheckboxLine(done, 0);
    expect(undone).toBe('- [ ] Read a chapter');

    const div = insertDivider('Before', { start: 6, end: 6 });
    expect(div.value).toContain('---');
  });

  it('continues checkboxes/bullets on Enter and exits on empty item', () => {
    const next = handleSmartEnter('- [ ] First task', { start: 16, end: 16 });
    expect(next?.value).toBe('- [ ] First task\n- [ ] ');

    const exit = handleSmartEnter('- [ ] ', { start: 6, end: 6 });
    expect(exit?.value).toBe('');
  });

  it('strips raw Markdown syntax for calm previews', () => {
    const raw = '## Morning\n**Warm tea** and *rain* ==calm==\n- [x] Walk\n- [ ] Read';
    const preview = stripMarkdownForPreview(raw);
    expect(preview).not.toContain('##');
    expect(preview).not.toContain('**');
    expect(preview).not.toContain('==');
    expect(preview).toContain('calm');
    expect(preview).toContain('Morning');
    expect(preview).toContain('Warm tea');
    expect(preview).toContain('✓ Walk');
    expect(preview).toContain('○ Read');
  });
});
