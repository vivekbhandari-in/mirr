import { describe, expect, it } from 'vitest';
import { hashPasscode, isValidPin, verifyPasscode } from './lock';

describe('lock service', () => {
  it('validates exactly four ASCII digits', () => {
    expect(isValidPin('0429')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12ab')).toBe(false);
  });

  it('hashes and verifies passcodes without storing plaintext', async () => {
    const hash = await hashPasscode('2580');
    expect(hash).not.toContain('2580');
    expect(await verifyPasscode('2580', hash)).toBe(true);
    expect(await verifyPasscode('1234', hash)).toBe(false);
  });
});
