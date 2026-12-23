import { createHmac, timingSafeEqual } from 'crypto';

/**
 * A link that opens one order without asking for the phone (M-29).
 *
 * Stateless: the token is an HMAC of the order number and the phone it was
 * placed with, under a key derived from LINK_SECRET (never the key itself; see
 * common/link-secrets.ts). Anyone holding the link sees what tracking by
 * number + phone shows — no more. Rotating LINK_SECRET retires every link
 * unless the old value stays in LINK_SECRET_PREVIOUS; rotating the session
 * secret leaves them working (R-23).
 */
const LENGTH = 22; // base64url chars ≈ 132 bits

const keyFrom = (secret: string) =>
  createHmac('sha256', secret).update('nasch:order-tracking-link:v1').digest();

export function trackingToken(
  secret: string,
  orderNumber: string,
  phone: string,
): string {
  return createHmac('sha256', keyFrom(secret))
    .update(`${orderNumber.toUpperCase()}|${phone}`)
    .digest('base64url')
    .slice(0, LENGTH);
}

/** True when `token` was signed with any of `secrets` (current first, then previous). */
export function tokenMatches(
  secrets: readonly string[],
  orderNumber: string,
  phone: string,
  token: string,
): boolean {
  const got = Buffer.from(token);
  return secrets.some((secret) => {
    const want = Buffer.from(trackingToken(secret, orderNumber, phone));
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

export function trackingUrl(
  frontendUrl: string,
  locale: string,
  orderNumber: string,
  token: string,
): string {
  const base = frontendUrl.replace(/\/+$/, '');
  return `${base}/${locale}/order/${encodeURIComponent(orderNumber)}?t=${token}`;
}
