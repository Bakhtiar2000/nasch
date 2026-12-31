/**
 * Cloudflare Turnstile (M-60, D-93): the rules the service follows, kept
 * apart so they can be tested without a network.
 */
export const SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** The header a protected request carries its token in. */
export const BOT_CHECK_HEADER = 'x-bot-check';
export const VERIFY_TIMEOUT_MS = 5_000;
/** Cloudflare caps a token at 2048 characters. */
export const MAX_TOKEN = 2048;

export type BotCheckResult = 'passed' | 'refused' | 'unavailable';

/**
 * What Cloudflare's answer means. A clear "no" refuses; an answer that is
 * not an answer (Cloudflare down, a 5xx, garbage) lets the request through:
 * rate limits still apply, and an outage at Cloudflare must not stop people
 * signing up or ordering.
 */
export function readVerdict(status: number, body: unknown): BotCheckResult {
  if (status >= 500) return 'unavailable';
  if (!body || typeof body !== 'object') return 'unavailable';
  const success = (body as { success?: unknown }).success;
  if (success === true) return 'passed';
  if (success === false) {
    const codes = (body as { 'error-codes'?: unknown })['error-codes'];
    // Our own misconfiguration is not the visitor's fault (logged loudly).
    if (
      Array.isArray(codes) &&
      codes.some(
        (c) => c === 'invalid-input-secret' || c === 'missing-input-secret',
      )
    )
      return 'unavailable';
    return 'refused';
  }
  return 'unavailable';
}

export const plausibleToken = (t: unknown): t is string =>
  typeof t === 'string' && t.length > 0 && t.length <= MAX_TOKEN;

export const BOT_CHECK_MESSAGE =
  'Please complete the check that you are not a robot, then try again.';
