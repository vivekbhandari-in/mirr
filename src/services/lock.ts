/**
 * Casual local 4-digit passcode hashing helper.
 * Uses SHA-256 with a random per-device salt in secure contexts (HTTPS / localhost),
 * with a deterministic salted fallback so local HTTP testing never fails.
 * Remains backwards-compatible with legacy `sha256-` / `fb-` hashes.
 */

const LEGACY_SALT = 'mirr-local-veil-v1::';

function randomSaltHex(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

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

async function digestWithSalt(salt: string, pin: string): Promise<string> {
  const salted = `${salt}${pin}`;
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

export async function hashPasscode(pin: string): Promise<string> {
  const salt = randomSaltHex();
  const digest = await digestWithSalt(salt, pin);
  return `v2$${salt}$${digest}`;
}

export async function verifyPasscode(pin: string, expectedHash: string): Promise<boolean> {
  if (expectedHash.startsWith('v2$')) {
    const parts = expectedHash.split('$');
    if (parts.length !== 3) return false;
    const salt = parts[1] ?? '';
    const storedDigest = parts[2] ?? '';
    const actual = await digestWithSalt(salt, pin);
    return actual === storedDigest;
  }
  // Legacy hash verification (backwards compatible)
  const legacyActual = await digestWithSalt(LEGACY_SALT, pin);
  return legacyActual === expectedHash;
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}
