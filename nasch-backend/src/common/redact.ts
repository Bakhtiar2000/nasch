/**
 * Route prefixes whose *next* path segment is a secret.
 *
 * `GET /cart/guest/:guestToken` identifies a guest's cart by a bearer token
 * carried in the URL (see `OPEN_ITEMS.md` F-26), and a platform invoice's pay
 * link does the same. Writing the raw path to a log
 * would copy that secret into every log line, every log shipper and every
 * retained archive — turning "a token in a URL" into "a token in a URL and in
 * permanent storage". Access logs are read by more people, and kept longer,
 * than almost anything else the process writes.
 *
 * Each entry is matched against the leading segments of the path; the segment
 * immediately after the match is replaced.
 */
const SECRET_PATH_PREFIXES: readonly string[][] = [
  ['cart', 'guest'],
  // An invoice's pay link token (D-27): whoever holds it can see and pay
  // that invoice. `GET /platform/public/invoices/:token` and `.../pay`.
  ['platform', 'public', 'invoices'],
];

/**
 * Literal sub-routes that follow one of those prefixes and are *not* secrets.
 *
 * `POST /cart/guest/token` is the route that mints a guest token; the word
 * "token" is the route name, not a value. Redacting it costs real legibility —
 * token minting is exactly the sort of event an access log should show — and
 * hides nothing, since no secret is present.
 *
 * Anything not on this list is redacted, so the failure direction is safe: a
 * sub-route added later and forgotten here is merely logged as `<redacted>`,
 * never leaked.
 */
const PUBLIC_SUBROUTES = new Set(['token']);

/**
 * Query-string keys whose values are never written to a log: secrets, and
 * personal data (SECURITY.md §8, log leakage). `phone` and `t` are the order
 * tracking lookup (`/orders/track?number&phone` or the signed link's `t`);
 * `email` the unsubscribe and subscriber routes; `q` and `searchTerm` are
 * what staff and shoppers type into a search box, which is often a phone
 * number, a name or an address. Matched on the whole key, case ignored.
 */
const SECRET_QUERY_KEYS =
  /token|secret|password|passwd|key|val_id|sign|phone|email|^t$|^q$|search/i;

export const REDACTED = '<redacted>';

/**
 * Strip secrets out of a URL before it is logged.
 *
 * Used by both places that write a URL to the log — the request logger and the
 * error filter — because a redaction applied in only one of them is not a
 * redaction: the failing requests are the ones most likely to be logged, read
 * and pasted into a ticket.
 */
export function redactUrl(url: string): string {
  /**
   * Accept an absolute URL as well as a path.
   *
   * The prefixes below are matched from the *first* path segment, so an
   * absolute URL used to fall straight through unredacted: the segments of
   * `https://api.example.com/cart/guest/tok` begin `https:`, `api.example.com`,
   * and `['cart','guest']` never matches at index 0. It returned the token
   * intact and said nothing.
   *
   * That went unnoticed while the only callers passed `req.originalUrl`, which
   * is always a path. Error reporting collects an absolute URL, so the hole
   * became reachable — and a redaction that silently no-ops on one input shape
   * is the worst kind, because every call site looks correct. Split the origin
   * off, redact the rest, put it back.
   */
  const origin = /^[a-z][a-z0-9+.-]*:\/\/[^/]*/i.exec(url);
  if (origin) {
    return origin[0] + redactUrl(url.slice(origin[0].length) || '/');
  }

  const [rawPath, rawQuery] = url.split('?');

  const segments = rawPath.split('/').filter(Boolean);
  for (const prefix of SECRET_PATH_PREFIXES) {
    const matches = prefix.every((segment, i) => segments[i] === segment);
    if (
      matches &&
      segments.length > prefix.length &&
      !PUBLIC_SUBROUTES.has(segments[prefix.length])
    ) {
      segments[prefix.length] = REDACTED;
    }
  }
  const path = '/' + segments.join('/');

  if (!rawQuery) return path;

  const query = rawQuery
    .split('&')
    .map((pair) => {
      const [key] = pair.split('=');
      return SECRET_QUERY_KEYS.test(key) ? `${key}=${REDACTED}` : pair;
    })
    .join('&');

  return `${path}?${query}`;
}
