import { describe, expect, it } from 'vitest';
import { hashPasscode, isValidPin, verifyPasscode } from './lock';

describe('lock service', () => {
  it('validates exactly four ASCII digits', () => {
    expect(isValidPin('0429')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12ab')).toBe(false);
  });

  it('hashes and verifies passcodes with per-device random salts without storing plaintext', async () => {
    const hash1 = await hashPasscode('2580');
    const hash2 = await hashPasscode('2580');
    expect(hash1.startsWith('v2$')).toBe(true);
    expect(hash1).not.toBe(hash2);
    expect(hash1).not.toContain('2580');
    expect(await verifyPasscode('2580', hash1)).toBe(true);
    expect(await verifyPasscode('2580', hash2)).toBe(true);
    expect(await verifyPasscode('1234', hash1)).toBe(false);
  });
});
