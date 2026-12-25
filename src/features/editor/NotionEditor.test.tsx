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
});
