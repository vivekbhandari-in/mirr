import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RichPreview } from './RichPreview';

describe('RichPreview', () => {
  it('renders H1-H4, bold, italic, and toggles checkboxes interactively', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(
      <RichPreview
        content={
          '# Title\n## Sub\n### Section\n#### Label\n**Bold**, *italic*, ==highlight==, <u>under</u>, ~~strike~~, `code`, and <span data-ink="ocean">calm</span>\n- [ ] Call mom'
        }
        onToggleCheckbox={onToggle}
        onEditSketch={vi.fn()}
        onSwitchToWrite={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Sub' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Section' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Label' })).toBeInTheDocument();
    expect(screen.getByText('Bold').tagName).toBe('STRONG');
    expect(screen.getByText('italic').tagName).toBe('EM');
    expect(screen.getByText('highlight').tagName).toBe('MARK');
    expect(screen.getByText('under').tagName).toBe('U');
    expect(screen.getByText('strike').tagName).toBe('S');
    expect(screen.getByText('code').tagName).toBe('CODE');
    expect(screen.getByText('calm')).toHaveAttribute('data-ink', 'ocean');

    await user.click(screen.getByRole('checkbox', { name: 'Call mom' }));
    expect(onToggle).toHaveBeenCalledWith(5);
  });

  it('shows attached sketch preview and opens draw mode on tap', async () => {
    const user = userEvent.setup();
    const onEditSketch = vi.fn();

    render(
      <RichPreview
        content=""
        sketchDataUrl="data:image/png;base64,iVBORw0KGgo="
        onToggleCheckbox={vi.fn()}
        onEditSketch={onEditSketch}
        onSwitchToWrite={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Edit sketch' }));
    expect(onEditSketch).toHaveBeenCalledTimes(1);
  });

  it('renders nested inline styles without leaking raw markdown delimiters', () => {
    render(<RichPreview content="**==bold highlight==** and ~~*crossed*~~" />);
    const mark = screen.getByText('bold highlight');
    expect(mark.tagName).toBe('MARK');
    expect(mark.parentElement?.tagName).toBe('STRONG');
    const em = screen.getByText('crossed');
    expect(em.tagName).toBe('EM');
    expect(em.parentElement?.tagName).toBe('S');
  });
});
