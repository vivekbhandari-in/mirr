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

  it('shows skippable Welcome once, minimalist Home with only note card CTA, saves and persists', async () => {
    const user = userEvent.setup();
    render(<App />);

    // First-run welcome appears once Dexie hydrates
    expect(await screen.findByRole('dialog', { name: 'Welcome to MIRR' })).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText(/what should we call you/i), 'Adnan');
    await user.click(screen.getByRole('button', { name: 'Start journaling' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Welcome to MIRR' })).not.toBeInTheDocument();
    });

    const homeMain = screen.getByRole('main', { name: 'Home' });
    expect(within(homeMain).getByRole('heading', { name: 'Hey, Adnan' })).toBeInTheDocument();

    // Shortcuts row and Start writing button are removed
    expect(within(homeMain).queryByRole('group', { name: 'Quick actions' })).not.toBeInTheDocument();
    expect(within(homeMain).queryByRole('button', { name: 'Start writing' })).not.toBeInTheDocument();

    // Clicking the note card directly opens the editor
    await user.click(within(homeMain).getByRole('button', { name: /write note for/i }));
    const editor = screen.getByRole('dialog', { name: /journal entry for/i });
    const textarea = within(editor).getByRole('textbox', { name: 'Journal entry' });
    await user.type(textarea, 'A calm evening page.');
    await user.click(within(editor).getByRole('button', { name: 'Keep this page' }));

    // Toast confirms save
    await waitFor(() => {
      expect(screen.getByText('Kept. This page is yours.')).toBeInTheDocument();
    });

    // Home preview updates with saved text and cue switches to continuing
    expect(within(homeMain).getByText('A calm evening page.')).toBeInTheDocument();
    expect(within(homeMain).getByText('Tap to continue')).toBeInTheDocument();

    // Journal lists the saved entry
    const nav = screen.getByRole('navigation', { name: 'Primary navigation' });
    await user.click(within(nav).getByRole('button', { name: 'Journal' }));
    const journalMain = screen.getByRole('main', { name: 'Journal' });
    expect(within(journalMain).getByText('A calm evening page.')).toBeInTheDocument();

    // Settings allows returning Home via Back
    await user.click(within(nav).getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByText(/not encrypted/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Home' }));
    expect(screen.getByRole('main', { name: 'Home' })).toBeInTheDocument();
  });

  it('lets user skip welcome, open optional prompts inside editor, and never saves blank entries', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('dialog', { name: 'Welcome to MIRR' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Welcome to MIRR' })).not.toBeInTheDocument();
    });
    const homeMain = screen.getByRole('main', { name: 'Home' });
    expect(within(homeMain).getByRole('heading', { name: 'Hey, you' })).toBeInTheDocument();

    await user.click(within(homeMain).getByRole('button', { name: /write note for/i }));
    const editor = screen.getByRole('dialog', { name: /journal entry for/i });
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
