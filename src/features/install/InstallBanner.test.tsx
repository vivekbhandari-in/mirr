import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InstallBanner } from './InstallBanner';

describe('InstallBanner', () => {
  it('triggers native install when beforeinstallprompt is available', async () => {
    const user = userEvent.setup();
    const onInstall = vi.fn(async () => 'accepted' as const);
    render(
      <InstallBanner
        isIos={false}
        hasNativePrompt={true}
        onInstall={onInstall}
        onLater={vi.fn()}
        onDontShowAgain={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Install app' }));
    expect(onInstall).toHaveBeenCalledTimes(1);
  });

  it('shows iOS Share -> Add to Home Screen instructions when toggled', async () => {
    const user = userEvent.setup();
    render(
      <InstallBanner
        isIos={true}
        hasNativePrompt={false}
        onInstall={vi.fn(async () => 'unavailable' as const)}
        onLater={vi.fn()}
        onDontShowAgain={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'How to install' }));
    expect(screen.getByText(/Add to Home Screen/i)).toBeInTheDocument();
  });

  it('calls Later and Don\'t show again handlers cleanly', async () => {
    const user = userEvent.setup();
    const onLater = vi.fn();
    const onDontShowAgain = vi.fn();
    render(
      <InstallBanner
        isIos={false}
        hasNativePrompt={false}
        onInstall={vi.fn(async () => 'unavailable' as const)}
        onLater={onLater}
        onDontShowAgain={onDontShowAgain}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Later' }));
    expect(onLater).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Dismiss for now' }));
    expect(onLater).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('button', { name: "Don't show again" }));
    expect(onDontShowAgain).toHaveBeenCalledTimes(1);
  });
});
