import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { KeyboardGlassBar } from './KeyboardGlassBar';

const baseProps = {
  visible: true,
  keyboardOffset: 0,
  hasSelection: false,
  activeBlockType: 'p' as const,
  canUndo: true,
  drawOpen: false,
  annotateOpen: false,
  onUndo: vi.fn(),
  onToggleDraw: vi.fn(),
  onToggleAnnotate: vi.fn(),
  onTogglePrompts: vi.fn(),
  onToggleSeal: vi.fn(),
  onBlockType: vi.fn(),
  onInsertDivider: vi.fn(),
  onInlineFormat: vi.fn(),
  onDismissKeyboard: vi.fn(),
};

describe('KeyboardGlassBar', () => {
  it('renders idle controls and opens Aa and + glass popovers', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const onToggleDraw = vi.fn();
    const onBlockType = vi.fn();
    const onTogglePrompts = vi.fn();
    const onDismissKeyboard = vi.fn();

    render(
      <KeyboardGlassBar
        {...baseProps}
        onUndo={onUndo}
        onToggleDraw={onToggleDraw}
        onBlockType={onBlockType}
        onTogglePrompts={onTogglePrompts}
        onDismissKeyboard={onDismissKeyboard}
      />,
    );

    const toolbar = screen.getByRole('toolbar', { name: 'Editor toolbar' });
    expect(within(toolbar).getByRole('button', { name: 'Text styles' })).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: 'Undo' })).toBeEnabled();
    expect(within(toolbar).getByRole('button', { name: 'Insert' })).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: 'Draw' })).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: 'Dismiss keyboard' })).toBeInTheDocument();

    await user.click(within(toolbar).getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);

    await user.click(within(toolbar).getByRole('button', { name: 'Draw' }));
    expect(onToggleDraw).toHaveBeenCalledTimes(1);

    await user.click(within(toolbar).getByRole('button', { name: 'Text styles' }));
    const styleMenu = screen.getByRole('menu', { name: 'Text styles' });
    expect(within(styleMenu).getByRole('menuitem', { name: 'Checklist' })).toBeInTheDocument();
    await user.click(within(styleMenu).getByRole('menuitem', { name: 'H2' }));
    expect(onBlockType).toHaveBeenCalledWith('h2');

    await user.click(within(toolbar).getByRole('button', { name: 'Insert' }));
    const insertMenu = screen.getByRole('menu', { name: 'Insert block' });
    await user.click(within(insertMenu).getByRole('menuitem', { name: 'Prompt' }));
    expect(onTogglePrompts).toHaveBeenCalledTimes(1);

    await user.click(within(toolbar).getByRole('button', { name: 'Dismiss keyboard' }));
    expect(onDismissKeyboard).toHaveBeenCalledTimes(1);
  });

  it('morphs to text style toolbar when text is selected and dispatches inline commands', async () => {
    const user = userEvent.setup();
    const onInlineFormat = vi.fn();
    const onToggleAnnotate = vi.fn();

    render(
      <KeyboardGlassBar
        {...baseProps}
        hasSelection
        onInlineFormat={onInlineFormat}
        onToggleAnnotate={onToggleAnnotate}
      />,
    );

    const toolbar = screen.getByRole('toolbar', { name: 'Text style toolbar' });
    await user.click(within(toolbar).getByRole('button', { name: 'Bold' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Italic' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Underline' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Strikethrough' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Inline code' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Highlight' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Draw over text' }));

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
