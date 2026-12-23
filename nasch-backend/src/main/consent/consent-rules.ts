import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { normaliseBdPhone } from 'src/common/bd-phone';

/** The form consent is stored under: lower-case email, E.164 phone. */
export function consentSubject(
  channel: 'EMAIL' | 'SMS',
  raw: string,
): string | null {
  if (channel === 'SMS') return normaliseBdPhone(raw);
  const email = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** The latest row decides; no row means no consent. */
export const isGranted = (latest: { status: string } | null | undefined) =>
  latest?.status === 'GRANTED';

// ---- double opt-in -----------------------------------------------------

/** 48 hours to click the confirmation link. */
export const CONFIRM_TTL_MS = 48 * 3_600_000;

export const newToken = () => randomBytes(24).toString('base64url');
export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

// ---- unsubscribe links ---------------------------------------------------
// Stateless and permanent for an address: an HMAC of the email under a key
// derived from LINK_SECRET (common/link-secrets.ts), so every message can carry
// one without a lookup, and a session-secret rotation leaves them working.

const LENGTH = 22;
const keyFrom = (secret: string) =>
  createHmac('sha256', secret).update('nasch:unsubscribe-link:v1').digest();

export function unsubscribeToken(secret: string, email: string): string {
  return createHmac('sha256', keyFrom(secret))
    .update(email.toLowerCase())
    .digest('base64url')
    .slice(0, LENGTH);
}

/** True when `token` was signed with any of `secrets` (current first, then previous). */
export function unsubscribeMatches(
  secrets: readonly string[],
  email: string,
  token: string,
): boolean {
  const got = Buffer.from(token);
  return secrets.some((secret) => {
    const want = Buffer.from(unsubscribeToken(secret, email));
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

const root = (base: string, locale: string) =>
  `${base.replace(/\/+$/, '')}${locale === 'en' ? '/en' : ''}`;

export const confirmUrl = (base: string, locale: string, token: string) =>
  `${root(base, locale)}/newsletter/confirm?t=${encodeURIComponent(token)}`;

export const unsubscribeUrl = (
  base: string,
  locale: string,
  email: string,
  token: string,
) =>
  `${root(base, locale)}/newsletter/unsubscribe?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`;
