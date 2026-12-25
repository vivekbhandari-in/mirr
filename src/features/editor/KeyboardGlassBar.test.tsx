import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { KeyboardGlassBar } from './KeyboardGlassBar';

const baseProps = {
  visible: true,
  keyboardOffset: 0,
  keyboardOpen: true,
  hasSelection: false,
  activeBlockType: 'p' as const,
  canUndo: true,
  drawOpen: false,
  annotateOpen: false,
  arrangeMode: false,
  onUndo: vi.fn(),
  onToggleDraw: vi.fn(),
  onToggleAnnotate: vi.fn(),
  onToggleArrange: vi.fn(),
  onTogglePrompts: vi.fn(),
  onToggleSeal: vi.fn(),
  onBlockType: vi.fn(),
  onInsertDivider: vi.fn(),
  onInlineFormat: vi.fn(),
  onTextColor: vi.fn(),
  onDismissKeyboard: vi.fn(),
  onShowKeyboard: vi.fn(),
};

describe('KeyboardGlassBar', () => {
  it('renders idle controls, Aa cozy color palette, + Arrange option, and Hide keyboard toggle', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const onToggleDraw = vi.fn();
    const onToggleArrange = vi.fn();
    const onBlockType = vi.fn();
    const onTextColor = vi.fn();
    const onTogglePrompts = vi.fn();
    const onDismissKeyboard = vi.fn();

    render(
      <KeyboardGlassBar
        {...baseProps}
        keyboardOpen
        canRedo
        onUndo={onUndo}
        onRedo={onRedo}
        onToggleDraw={onToggleDraw}
        onToggleArrange={onToggleArrange}
        onBlockType={onBlockType}
        onTextColor={onTextColor}
        onTogglePrompts={onTogglePrompts}
        onDismissKeyboard={onDismissKeyboard}
      />,
    );

    const toolbar = screen.getByRole('toolbar', { name: 'Editor toolbar' });
    expect(within(toolbar).getByRole('button', { name: 'Text styles' })).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: 'Undo' })).toBeEnabled();
    expect(within(toolbar).getByRole('button', { name: 'Redo' })).toBeEnabled();
    expect(within(toolbar).getByRole('button', { name: 'Insert' })).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: 'Draw' })).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: 'Hide keyboard' })).toBeInTheDocument();

    await user.click(within(toolbar).getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);

    await user.click(within(toolbar).getByRole('button', { name: 'Redo' }));
    expect(onRedo).toHaveBeenCalledTimes(1);

    await user.click(within(toolbar).getByRole('button', { name: 'Draw' }));
    expect(onToggleDraw).toHaveBeenCalledTimes(1);

    // Aa menu -> Headings + Cozy colors
    await user.click(within(toolbar).getByRole('button', { name: 'Text styles' }));
    const styleMenu = screen.getByRole('menu', { name: 'Text styles' });
    expect(within(styleMenu).getByRole('menuitem', { name: 'Checklist' })).toBeInTheDocument();
    await user.click(within(styleMenu).getByRole('menuitem', { name: 'H2' }));
    expect(onBlockType).toHaveBeenCalledWith('h2');

    await user.click(within(toolbar).getByRole('button', { name: 'Text styles' }));
    await user.click(screen.getByRole('menuitem', { name: 'Terracotta text color' }));
    expect(onTextColor).toHaveBeenCalledWith('terracotta');

    // + menu -> Prompt & Arrange
    await user.click(within(toolbar).getByRole('button', { name: 'Insert' }));
    const insertMenu = screen.getByRole('menu', { name: 'Insert block' });
    await user.click(within(insertMenu).getByRole('menuitem', { name: 'Prompt' }));
    expect(onTogglePrompts).toHaveBeenCalledTimes(1);

    await user.click(within(toolbar).getByRole('button', { name: 'Insert' }));
    await user.click(screen.getByRole('menuitem', { name: 'Arrange blocks' }));
    expect(onToggleArrange).toHaveBeenCalledTimes(1);

    await user.click(within(toolbar).getByRole('button', { name: 'Hide keyboard' }));
    expect(onDismissKeyboard).toHaveBeenCalledTimes(1);
  });

  it('shows Show keyboard button when keyboard is hidden and re-opens it on click', async () => {
    const user = userEvent.setup();
    const onShowKeyboard = vi.fn();

    render(
      <KeyboardGlassBar
        {...baseProps}
        keyboardOpen={false}
        onShowKeyboard={onShowKeyboard}
      />,
    );

    const showBtn = screen.getByRole('button', { name: 'Show keyboard' });
    await user.click(showBtn);
    expect(onShowKeyboard).toHaveBeenCalledTimes(1);
  });

  it('morphs to text style toolbar when text is selected and dispatches inline + multi-line list commands', async () => {
    const user = userEvent.setup();
    const onInlineFormat = vi.fn();
    const onToggleAnnotate = vi.fn();
    const onBlockType = vi.fn();

    render(
      <KeyboardGlassBar
        {...baseProps}
        hasSelection
        onInlineFormat={onInlineFormat}
        onToggleAnnotate={onToggleAnnotate}
        onBlockType={onBlockType}
      />,
    );

    const toolbar = screen.getByRole('toolbar', { name: 'Text style toolbar' });
    await user.click(within(toolbar).getByRole('button', { name: 'Checklist' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Bullet list' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Bold' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Italic' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Underline' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Strikethrough' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Inline code' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Highlight' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Draw over text' }));

    expect(onBlockType.mock.calls.map((c) => c[0])).toEqual(['todo', 'bullet']);
    expect(onInlineFormat.mock.calls.map((c) => c[0])).toEqual([
      'bold',
      'italic',
      'underline',
      'strike',
      'code',
      'highlight',
    ]);
    expect(onToggleAnnotate).toHaveBeenCalledTimes(1);
  });
});
