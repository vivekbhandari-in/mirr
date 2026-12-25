import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { QuickMenu } from './QuickMenu';

describe('QuickMenu', () => {
  it('opens the minimized frosted menu with all features, theme switch, and Escape close', async () => {
    const user = userEvent.setup();
    const onWriteToday = vi.fn();
    const onDrawToday = vi.fn();
    const onOpenCalendar = vi.fn();
    const onOpenSettings = vi.fn();
    const onChangeTheme = vi.fn();
    const onInstallApp = vi.fn();
    const onUpdateApp = vi.fn();

    render(
      <QuickMenu
        theme="system"
        isInstalled={false}
        onWriteToday={onWriteToday}
        onDrawToday={onDrawToday}
        onOpenCalendar={onOpenCalendar}
        onOpenSettings={onOpenSettings}
        onChangeTheme={onChangeTheme}
        onInstallApp={onInstallApp}
        onUpdateApp={onUpdateApp}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Menu' });
    await user.click(trigger);

    const menu = screen.getByRole('menu', { name: 'All features' });
    expect(within(menu).getByRole('menuitem', { name: 'Write today' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Doodle' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Calendar & journal' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Settings & backup' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Download app' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Update app' })).toBeInTheDocument();

    await user.click(within(menu).getByRole('menuitem', { name: 'Update app' }));
    expect(onUpdateApp).toHaveBeenCalledTimes(1);

    await user.click(trigger);
    const menuAgain = screen.getByRole('menu', { name: 'All features' });
    await user.click(within(menuAgain).getByRole('menuitemradio', { name: 'Dark' }));
    expect(onChangeTheme).toHaveBeenCalledWith('dark');

    await user.click(within(menuAgain).getByRole('menuitem', { name: 'Settings & backup' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu', { name: 'All features' })).not.toBeInTheDocument();

    // Re-open and verify Escape closes cleanly
    await user.click(trigger);
    expect(screen.getByRole('menu', { name: 'All features' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu', { name: 'All features' })).not.toBeInTheDocument();
  });
});
