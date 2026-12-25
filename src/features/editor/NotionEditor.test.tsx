import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { NotionEditor, type NotionEditorHandle } from './NotionEditor';

function selectAcrossElements(startEl: HTMLElement, endEl: HTMLElement) {
  const startNode = startEl.firstChild ?? startEl;
  const endNode = endEl.firstChild ?? endEl;
  const endOffset =
    endNode.nodeType === Node.TEXT_NODE
      ? endNode.textContent?.length ?? 0
      : endNode.childNodes.length;
  const range = document.createRange();
  range.setStart(startNode, 0);
  range.setEnd(endNode, endOffset);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

describe('NotionEditor', () => {
  it('converts all selected lines to checkboxes and toggles them back to body text', () => {
    const ref = createRef<NotionEditorHandle>();
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        ref={ref}
        sessionKey="multi-todo-test"
        initialMarkdown={'Buy milk\nMorning walk\nRead chapter 2'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const blocks = screen.getAllByRole('textbox');
    expect(blocks).toHaveLength(3);

    act(() => {
      selectAcrossElements(blocks[0]!, blocks[2]!);
      ref.current?.setBlockType('todo');
    });

    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(onChangeMarkdown).toHaveBeenLastCalledWith(
      '- [ ] Buy milk\n- [ ] Morning walk\n- [ ] Read chapter 2',
    );

    // Same DOM nodes remain mounted AND selection stays intact — calling again toggles all back!
    const afterBlocks = screen.getAllByRole('textbox');
    expect(afterBlocks[0]).toBe(blocks[0]);
    expect(afterBlocks[2]).toBe(blocks[2]);

    act(() => {
      selectAcrossElements(afterBlocks[0]!, afterBlocks[2]!);
      ref.current?.setBlockType('todo');
    });

    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(onChangeMarkdown).toHaveBeenLastCalledWith(
      'Buy milk\nMorning walk\nRead chapter 2',
    );
  });

  it('converts all selected lines to bullet list items at once', () => {
    const ref = createRef<NotionEditorHandle>();
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        ref={ref}
        sessionKey="multi-bullet-test"
        initialMarkdown={'Alpha\nBeta\nGamma'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const blocks = screen.getAllByRole('textbox');
    act(() => {
      selectAcrossElements(blocks[0]!, blocks[1]!);
      ref.current?.setBlockType('bullet');
    });

    expect(onChangeMarkdown).toHaveBeenLastCalledWith('- Alpha\n- Beta\nGamma');
  });

  it('does not trigger shortcut conversion or jump caret when typing space mid-line', () => {
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        sessionKey="mid-space-test"
        initialMarkdown={'hello world'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const block = screen.getByRole('textbox');
    act(() => {
      block.focus();
      const textNode = block.firstChild as Text;
      textNode.textContent = '# hello  world';

      const sel = window.getSelection();
      const range = document.createRange();
      range.setStart(textNode, 8);
      range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(range);

      fireEvent.input(block);
    });

    // Block must remain a paragraph (not converted to H1) and caret must stay at offset 8
    expect(block.getAttribute('aria-label')).toBe('Journal text');
    expect(window.getSelection()?.anchorOffset).toBe(8);
  });

  it('converts existing non-empty lines to checkboxes one by one via []  prefix', () => {
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        sessionKey="prefix-existing-todo"
        initialMarkdown={'Buy milk\nCall mom\nRead'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const blocks = screen.getAllByRole('textbox');
    for (const [idx, label] of ['Buy milk', 'Call mom', 'Read'].entries()) {
      const el = blocks[idx]!;
      act(() => {
        el.focus();
        const textNode = el.firstChild as Text;
        textNode.textContent = `[] ${label}`;
        const sel = window.getSelection();
        const range = document.createRange();
        range.setStart(textNode, 3);
        range.collapse(true);
        sel?.removeAllRanges();
        sel?.addRange(range);
        fireEvent.input(el);
      });
    }

    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(onChangeMarkdown).toHaveBeenLastCalledWith(
      '- [ ] Buy milk\n- [ ] Call mom\n- [ ] Read',
    );
  });

  it('splits a line in the middle on Enter and preserves todo block type', () => {
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        sessionKey="enter-split-test"
        initialMarkdown={'- [ ] HelloWorld'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const block = screen.getByRole('textbox');
    act(() => {
      block.focus();
      const textNode = block.firstChild as Text;
      const sel = window.getSelection();
      const range = document.createRange();
      range.setStart(textNode, 5);
      range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(range);
      fireEvent.keyDown(block, { key: 'Enter' });
    });

    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(onChangeMarkdown).toHaveBeenLastCalledWith('- [ ] Hello\n- [ ] World');
  });

  it('unconverts non-empty todo on Backspace at start and merges paragraphs on Backspace', () => {
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        sessionKey="backspace-merge-test"
        initialMarkdown={'First\n- [ ] Second'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const blocks = screen.getAllByRole('textbox');
    const second = blocks[1]!;

    // 1st Backspace at offset 0 of todo -> converts back to plain paragraph keeping text
    act(() => {
      second.focus();
      const textNode = second.firstChild as Text;
      const sel = window.getSelection();
      const range = document.createRange();
      range.setStart(textNode, 0);
      range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(range);
      fireEvent.keyDown(second, { key: 'Backspace' });
    });

    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(onChangeMarkdown).toHaveBeenLastCalledWith('First\nSecond');

    // 2nd Backspace at offset 0 of paragraph -> merges into previous line
    act(() => {
      second.focus();
      const textNode = second.firstChild as Text;
      const sel = window.getSelection();
      const range = document.createRange();
      range.setStart(textNode, 0);
      range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(range);
      fireEvent.keyDown(second, { key: 'Backspace' });
    });

    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(onChangeMarkdown).toHaveBeenLastCalledWith('FirstSecond');
  });

  it('merges next block on Delete at end and syncs focused DOM on Undo/Redo', () => {
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        sessionKey="delete-undo-test"
        initialMarkdown={'One\nTwo'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const blocks = screen.getAllByRole('textbox');
    const first = blocks[0]!;

    act(() => {
      first.focus();
      const textNode = first.firstChild as Text;
      const sel = window.getSelection();
      const range = document.createRange();
      range.setStart(textNode, 3);
      range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(range);
      fireEvent.keyDown(first, { key: 'Delete' });
    });

    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(first.textContent).toBe('OneTwo');
    expect(onChangeMarkdown).toHaveBeenLastCalledWith('OneTwo');

    // Undo (Ctrl+Z) restores both blocks AND updates the focused DOM
    act(() => {
      fireEvent.keyDown(first, { key: 'z', ctrlKey: true });
    });

    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(screen.getAllByRole('textbox')[0]?.textContent).toBe('One');
    expect(screen.getAllByRole('textbox')[1]?.textContent).toBe('Two');

    // Redo (Ctrl+Shift+Z) re-applies the merge
    act(() => {
      fireEvent.keyDown(screen.getAllByRole('textbox')[0]!, {
        key: 'z',
        ctrlKey: true,
        shiftKey: true,
      });
    });

    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.getAllByRole('textbox')[0]?.textContent).toBe('OneTwo');
  });

  it('applies multi-block highlight and cozy text color cleanly without corrupting tags', () => {
    const ref = createRef<NotionEditorHandle>();
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        ref={ref}
        sessionKey="multi-inline-test"
        initialMarkdown={'==a== and ==b==\nPlain second line'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const blocks = screen.getAllByRole('textbox');
    act(() => {
      selectAcrossElements(blocks[0]!, blocks[1]!);
      ref.current?.inlineFormat('highlight');
    });

    // Must merge nested marks cleanly into one valid Markdown highlight (never ====)
    expect(onChangeMarkdown).toHaveBeenLastCalledWith(
      '==a and b==\n==Plain second line==',
    );

    // Multi-block cozy text color keeps both blocks separate and colored
    const updated = screen.getAllByRole('textbox');
    act(() => {
      selectAcrossElements(updated[0]!, updated[1]!);
      ref.current?.applyTextColor('sage');
    });

    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(onChangeMarkdown.mock.calls.at(-1)?.[0]).toContain('<span data-ink="sage">');
  });

  it('prevents Tab from moving focus out of the editor block', () => {
    render(
      <NotionEditor
        sessionKey="tab-test"
        initialMarkdown={'Keep focus'}
        placeholder="Write..."
        onChangeMarkdown={vi.fn()}
      />,
    );

    const block = screen.getByRole('textbox');
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => {
      block.focus();
      block.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
  });

  it('handles cross-block Backspace cleanly by merging prefix and suffix across lines', () => {
    const onChangeMarkdown = vi.fn();

    render(
      <NotionEditor
        sessionKey="cross-delete-test"
        initialMarkdown={'Hello world\nMiddle line\nGoodbye moon'}
        placeholder="Write..."
        onChangeMarkdown={onChangeMarkdown}
      />,
    );

    const blocks = screen.getAllByRole('textbox');
    act(() => {
      blocks[0]!.focus();
      const startNode = blocks[0]!.firstChild as Text;
      const endNode = blocks[2]!.firstChild as Text;
      const range = document.createRange();
      range.setStart(startNode, 5); // "Hello"
      range.setEnd(endNode, 7); // " moon"
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      fireEvent.keyDown(blocks[0]!, { key: 'Backspace' });
    });

    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(onChangeMarkdown).toHaveBeenLastCalledWith('Hello moon');
  });
});
