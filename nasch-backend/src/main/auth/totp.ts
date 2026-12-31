import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * RFC 6238 time-based one-time passwords (HMAC-SHA1, 6 digits, 30 s step) — what
 * every authenticator app speaks. Pure, so it is pinned against the RFC's own
 * test vectors. No dependency: the algorithm is thirty lines.
 */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.replace(/=+$/, '').replace(/\s/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) throw new Error('Invalid base32 text');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new 160-bit secret, base32 (what authenticator apps display). */
export const generateTotpSecret = () => base32Encode(randomBytes(20));

/** The code for a moment. `at` is Unix seconds. */
export function totpCode(
  secret: string,
  at = Math.floor(Date.now() / 1000),
  digits = TOTP_DIGITS,
): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / TOTP_STEP_SECONDS)));
  const hmac = createHmac('sha1', base32Decode(secret))
    .update(counter)
    .digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, '0');
}

/** Accepts the current step and one either side (clock drift), in constant time. */
export function verifyTotp(
  secret: string,
  code: string,
  at = Math.floor(Date.now() / 1000),
): boolean {
  return totpStep(secret, code, at) !== null;
}

/**
 * The 30-second step `code` belongs to (current or one either side), or null.
 * Every candidate is compared, so the time taken does not say which matched.
 * The caller records the step so the same code is not accepted twice.
 */
export function totpStep(
  secret: string,
  code: string,
  at = Math.floor(Date.now() / 1000),
): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  let step: number | null = null;
  for (const drift of [-1, 0, 1]) {
    const t = at + drift * TOTP_STEP_SECONDS;
    const expected = Buffer.from(totpCode(secret, t));
    if (timingSafeEqual(expected, Buffer.from(code)))
      step = Math.floor(t / TOTP_STEP_SECONDS);
  }
  return step;
}

export function otpauthUri(
  secret: string,
  label: string,
  issuer = 'NASCH',
): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(label)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;
}
