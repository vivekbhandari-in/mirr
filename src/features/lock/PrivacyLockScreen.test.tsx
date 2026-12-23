import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PrivacyLockScreen } from './PrivacyLockScreen';

describe('PrivacyLockScreen', () => {
  it('submits after 4 digits and shows error on wrong passcode', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async (pin: string) => pin === '1234');

    render(<PrivacyLockScreen mode="unlock" onSubmitPin={onSubmit} />);

    // Enter wrong PIN
    await user.click(screen.getByRole('button', { name: '9' }));
    await user.click(screen.getByRole('button', { name: '9' }));
    await user.click(screen.getByRole('button', { name: '9' }));
    await user.click(screen.getByRole('button', { name: '9' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('9999');
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(/wrong passcode/i);

    // Enter correct PIN
    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '3' }));
    await user.click(screen.getByRole('button', { name: '4' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('1234');
    });
  });
});
