import { createHmac, timingSafeEqual } from 'crypto';

/**
 * A link that opens one order without asking for the phone (M-29).
 *
 * Stateless: the token is an HMAC of the order number and the phone it was
 * placed with, under a key derived from ACCESS_SECRET (so it is never the
 * signing key itself). Anyone holding the link sees what tracking by number +
 * phone shows — no more. Rotating ACCESS_SECRET retires every link.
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

export function tokenMatches(
  secret: string,
  orderNumber: string,
  phone: string,
  token: string,
): boolean {
  const want = Buffer.from(trackingToken(secret, orderNumber, phone));
  const got = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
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
