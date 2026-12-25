import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../services/db';
import { App } from './App';

describe('MIRR end-to-end app flow', () => {
  beforeEach(async () => {
    await db.entries.clear();
    await db.settings.clear();
    delete document.documentElement.dataset.theme;
  });

  it('shows skippable Welcome once, Hey greeting above TopBar, read-only Home card opening Notion editor, and persists', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('dialog', { name: 'Welcome to MIRR' })).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText(/what should we call you/i), 'Adnan');
    await user.click(screen.getByRole('button', { name: 'Start journaling' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Welcome to MIRR' })).not.toBeInTheDocument();
    });

    const homeMain = screen.getByRole('main', { name: 'Home' });
    expect(within(homeMain).getByRole('heading', { name: 'Hey, Adnan' })).toBeInTheDocument();

    // Tapping the reference card opens the full Notion editor page (lazy-loaded)
    await user.click(within(homeMain).getByRole('button', { name: /write note for/i }));
    const editor = await screen.findByRole('dialog', { name: /journal entry for/i });
    const editable = within(editor).getByRole('textbox', { name: 'Journal text' });
    await user.click(editable);
    await user.type(editable, 'A calm evening page.');
    await user.click(within(editor).getByRole('button', { name: 'Back' }));

    await waitFor(() => {
      expect(screen.getByText('Kept. This page is yours.')).toBeInTheDocument();
    });

    // Home reference card updates with preview and Tap to edit
    expect(within(homeMain).getByText('A calm evening page.')).toBeInTheDocument();
    expect(within(homeMain).getByText('Tap to edit')).toBeInTheDocument();

    // Navigate to Journal via top-right Calendar icon next to Menu
    await user.click(within(homeMain).getByRole('button', { name: 'Calendar' }));
    const journalMain = await screen.findByRole('main', { name: 'Journal' });
    expect(within(journalMain).getByText('A calm evening page.')).toBeInTheDocument();

    // Return Home and open Settings via top-right QuickMenu
    await user.click(within(journalMain).getByRole('button', { name: 'Back to Home' }));
    const homeAgain = screen.getByRole('main', { name: 'Home' });
    await user.click(within(homeAgain).getByRole('button', { name: 'Menu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Settings & backup' }));
    const settingsMain = await screen.findByRole('main', { name: 'Settings' });
    expect(within(settingsMain).getByText(/not encrypted/i)).toBeInTheDocument();
    expect(within(settingsMain).getByRole('button', { name: 'Restore JSON backup' })).toBeInTheDocument();
    // Permanent website-only Download app button is visible in Settings
    expect(within(settingsMain).getByRole('button', { name: 'Download app' })).toBeInTheDocument();

    // Return Home via Back button
    await user.click(within(settingsMain).getByRole('button', { name: 'Back to Home' }));
    expect(screen.getByRole('main', { name: 'Home' })).toBeInTheDocument();
  });

  it('activates Mark text annotation overlay right over written text', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('dialog', { name: 'Welcome to MIRR' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Welcome to MIRR' })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /write note for/i }));
    const editor = await screen.findByRole('dialog', { name: /journal entry for/i });
    const editable = within(editor).getByRole('textbox', { name: 'Journal text' });
    await user.click(editable);
    expect(document.activeElement).toBe(editable);

    const toolbar = screen.getByRole('toolbar', { name: 'Editor toolbar' });
    await user.click(within(toolbar).getByRole('button', { name: 'Insert' }));
    await user.click(screen.getByRole('menuitem', { name: 'Mark' }));

    // Keyboard automatically hides when opening draw-over-text mode
    expect(document.activeElement).not.toBe(editable);

    const markBar = within(editor).getByRole('toolbar', { name: 'Draw over text tools' });
    expect(markBar).toBeInTheDocument();
    expect(within(markBar).getByRole('button', { name: 'Blue pen' })).toBeInTheDocument();
    expect(within(markBar).getByRole('button', { name: 'Red pen' })).toBeInTheDocument();
    expect(within(markBar).getByRole('button', { name: 'Highlighter marker' })).toBeInTheDocument();
    expect(within(markBar).getByRole('button', { name: 'Annotation eraser' })).toBeInTheDocument();
    await user.click(within(editor).getByRole('button', { name: 'Done' }));
    expect(within(editor).queryByRole('toolbar', { name: 'Draw over text tools' })).not.toBeInTheDocument();
  });

  it('opens Draw canvas above text via blue squiggle pill and keeps Draw mode open', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('dialog', { name: 'Welcome to MIRR' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Welcome to MIRR' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Hey, you' })).toBeInTheDocument();

    // Blue squiggle opens editor with Draw canvas right above writing area
    await user.click(screen.getByRole('button', { name: "Draw on today's page" }));
    const editor = await screen.findByRole('dialog', { name: /journal entry for/i });
    expect(within(editor).getByLabelText('Drawing canvas')).toBeInTheDocument();
    expect(within(editor).getByRole('textbox', { name: 'Journal text' })).toBeInTheDocument();

    // Prompt toggle works cleanly via the floating glass Insert popover
    const toolbar = screen.getByRole('toolbar', { name: 'Editor toolbar' });
    await user.click(within(toolbar).getByRole('button', { name: 'Insert' }));
    await user.click(screen.getByRole('menuitem', { name: 'Prompt' }));
    expect(
      within(editor).getByRole('group', { name: 'Optional writing prompts' }),
    ).toBeInTheDocument();

    await user.click(within(editor).getByRole('button', { name: 'Back' }));
    expect(await db.entries.count()).toBe(0);
  });

  it('opens today editor when pressing W on Home (desktop shortcut)', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('dialog', { name: 'Welcome to MIRR' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Welcome to MIRR' })).not.toBeInTheDocument();
    });

    await user.keyboard('w');
    const editor = await screen.findByRole('dialog', { name: /journal entry for/i });
    expect(editor).toBeVisible();
  });
});
