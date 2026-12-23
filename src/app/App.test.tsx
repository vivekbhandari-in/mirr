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

  it('shows skippable Welcome once, reference Home sheet, writes/saves/persists, and navigates via TopBar', async () => {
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

    // Tapping the paper note opens the editor
    await user.click(within(homeMain).getByRole('button', { name: /write note for/i }));
    const editor = screen.getByRole('dialog', { name: /journal entry for/i });
    const textarea = within(editor).getByRole('textbox', { name: 'Journal entry' });
    await user.type(textarea, 'A calm evening page.');
    await user.click(within(editor).getByRole('button', { name: 'Keep this page' }));

    await waitFor(() => {
      expect(screen.getByText('Kept. This page is yours.')).toBeInTheDocument();
    });

    // Home white paper updates with live text and Tap to continue
    expect(within(homeMain).getByText('A calm evening page.')).toBeInTheDocument();
    expect(within(homeMain).getByText('Tap to continue')).toBeInTheDocument();

    // Navigate to Journal via Sage Bookmark icon in TopBar
    await user.click(within(homeMain).getByRole('button', { name: 'Journal' }));
    const journalMain = screen.getByRole('main', { name: 'Journal' });
    expect(within(journalMain).getByText('A calm evening page.')).toBeInTheDocument();

    // Navigate to Settings via ••• button in TopBar
    await user.click(within(journalMain).getByRole('button', { name: 'Settings' }));
    const settingsMain = screen.getByRole('main', { name: 'Settings' });
    expect(within(settingsMain).getByText(/not encrypted/i)).toBeInTheDocument();

    // Return Home via Today pill
    await user.click(within(settingsMain).getByRole('button', { name: 'Today' }));
    expect(screen.getByRole('main', { name: 'Home' })).toBeInTheDocument();
  });

  it('lets user skip welcome, open prompts, and launch Draw mode via floating blue squiggle pill', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('dialog', { name: 'Welcome to MIRR' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Welcome to MIRR' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Hey, you' })).toBeInTheDocument();

    // Tapping blue squiggle opens straight into Draw mode on the dot grid
    await user.click(screen.getByRole('button', { name: "Draw on today's page" }));
    const editor = screen.getByRole('dialog', { name: /journal entry for/i });
    expect(within(editor).getByLabelText('Drawing canvas')).toBeInTheDocument();

    // Switch to Write mode and check Prompt button
    await user.click(within(editor).getByRole('tab', { name: 'Write' }));
    await user.click(within(editor).getByRole('button', { name: 'Prompt' }));
    expect(
      within(editor).getByRole('group', { name: 'Optional writing prompts' }),
    ).toBeInTheDocument();

    await user.click(within(editor).getByRole('button', { name: 'Keep this page' }));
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
    const editor = screen.getByRole('dialog', { name: /journal entry for/i });
    expect(editor).toBeVisible();
  });
});
