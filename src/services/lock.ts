/**
 * Casual local 4-digit passcode hashing helper.
 * Uses SHA-256 via Web Crypto in secure contexts (HTTPS / localhost),
 * with a pure deterministic fallback so local HTTP LAN testing never fails.
 */

const SALT = 'mirr-local-veil-v1::';

function fallbackDigest(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb-${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export async function hashPasscode(pin: string): Promise<string> {
  const salted = `${SALT}${pin}`;
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    const data = new TextEncoder().encode(salted);
    const buffer = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(buffer));
    return `sha256-${bytes.map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return fallbackDigest(salted);
}

export async function verifyPasscode(pin: string, expectedHash: string): Promise<boolean> {
  const actual = await hashPasscode(pin);
  return actual === expectedHash;
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}
