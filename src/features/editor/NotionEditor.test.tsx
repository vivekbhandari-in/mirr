import { act, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { NotionEditor, type NotionEditorHandle } from './NotionEditor';
import { markdownToTiptapDoc, tiptapDocToMarkdown } from './tiptapMarkdown';

describe('tiptapMarkdown converter', () => {
  it('round-trips headings, checkboxes, bullets, quotes, dividers, and nested inline marks losslessly', () => {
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

    const doc = markdownToTiptapDoc(md);
    expect(tiptapDocToMarkdown(doc)).toBe(md);
  });

  it('serializes blank document to empty string', () => {
    expect(tiptapDocToMarkdown(markdownToTiptapDoc(''))).toBe('');
  });
});

describe('NotionEditor (Tiptap)', () => {
  it('renders a single unified contentEditable ProseMirror document', () => {
    render(
      <NotionEditor
        sessionKey="single-doc"
        initialMarkdown={'Line one\nLine two'}
        placeholder="Write..."
        onChangeMarkdown={vi.fn()}
      />,
    );

    const textboxes = screen.getAllByRole('textbox', { name: 'Journal text' });
    expect(textboxes).toHaveLength(1);
    expect(textboxes[0]?.textContent).toContain('Line one');
    expect(textboxes[0]?.textContent).toContain('Line two');
  });

  it('converts all selected lines to checkboxes and back via setBlockType', () => {
    const ref = createRef<NotionEditorHandle>();
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        ref={ref}
        sessionKey="multi-todo-tiptap"
        initialMarkdown={'Buy milk\nMorning walk\nRead chapter 2'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    act(() => {
      ref.current?.selectAll();
      ref.current?.setBlockType('todo');
    });

    expect(screen.getAllByRole('checkbox')).toHaveLength(3);

    // Select all 3 task items again and toggle back to plain paragraphs
    act(() => {
      ref.current?.selectAll();
      ref.current?.setBlockType('todo');
    });
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('toggles bullet lists, inline highlight, bold, and cozy ink colors cleanly', () => {
    const ref = createRef<NotionEditorHandle>();
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        ref={ref}
        sessionKey="inline-tiptap"
        initialMarkdown={'Alpha\nBeta'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const editorEl = screen.getByRole('textbox', { name: 'Journal text' });
    act(() => {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editorEl);
      sel?.removeAllRanges();
      sel?.addRange(range);
      ref.current?.setBlockType('bullet');
      ref.current?.inlineFormat('bold');
      ref.current?.inlineFormat('highlight');
      ref.current?.applyTextColor('sage');
      ref.current?.flushPending();
    });

    const lastMd = String(onChangeMarkdown.mock.calls.at(-1)?.[0] ?? '');
    expect(lastMd).toContain('- ');
    expect(lastMd).toContain('Alpha');
    expect(lastMd).toContain('Beta');
  });

  it('supports Undo and Redo via imperative handle', () => {
    const ref = createRef<NotionEditorHandle>();
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        ref={ref}
        sessionKey="undo-redo-tiptap"
        initialMarkdown={'Start text'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    act(() => {
      ref.current?.setBlockType('h1');
      ref.current?.flushPending();
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Start text');

    act(() => {
      ref.current?.undo();
      ref.current?.flushPending();
    });
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();

    act(() => {
      ref.current?.redo();
      ref.current?.flushPending();
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Start text');
  });

  it('exposes block reorder controls when Arrange mode is active', () => {
    const ref = createRef<NotionEditorHandle>();
    render(
      <NotionEditor
        ref={ref}
        sessionKey="arrange-tiptap"
        initialMarkdown={'First\nSecond'}
        placeholder="Write..."
        arrangeMode
        onChangeMarkdown={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Move block 1 down' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move block 2 up' })).toBeInTheDocument();
  });
});
