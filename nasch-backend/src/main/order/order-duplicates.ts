/**
 * Duplicate-order detection (SECURITY.md §3, R-24, D-61). The same phone,
 * the same delivery address and the same basket within a few minutes is
 * usually a double submit from two tabs, a shopper who did not see the
 * confirmation, or someone testing a stolen identity. The new order is put
 * on hold for staff to look at; it is never refused, and the customer is
 * never told.
 *
 * Exact replays (the same Idempotency-Key) never get here: they return the
 * first order.
 */

export interface DuplicateCandidate {
  orderNumber: string;
  placedAt: Date;
  thanaId: string;
  line1: string;
  lines: { variantId: string; quantity: number }[];
}

/** The basket as a comparable string: each variant once, quantities summed, sorted. */
export function basketSignature(
  lines: { variantId: string; quantity: number }[],
): string {
  const byVariant = new Map<string, number>();
  for (const l of lines)
    byVariant.set(l.variantId, (byVariant.get(l.variantId) ?? 0) + l.quantity);
  return [...byVariant]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([id, q]) => `${id}:${q}`)
    .join('|');
}

/**
 * The street line as a person would compare it: case, spacing and
 * punctuation do not make a different address ("House 12, Road 5" is
 * "house 12 road 5"). Bengali letters and digits are kept as they are.
 */
export function addressKey(thanaId: string, line1: string): string {
  const street = line1
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();
  return `${thanaId}|${street}`;
}

/**
 * The earlier order this one repeats, if any: same address and same basket,
 * placed within `windowMinutes` before `placedAt`. The phone is matched by
 * the query that found the candidates. The most recent match wins.
 */
export function duplicateOf(
  order: DuplicateCandidate,
  earlier: DuplicateCandidate[],
  windowMinutes: number,
): DuplicateCandidate | null {
  if (windowMinutes <= 0) return null;
  const since = order.placedAt.getTime() - windowMinutes * 60_000;
  const address = addressKey(order.thanaId, order.line1);
  const basket = basketSignature(order.lines);
  return (
    earlier
      .filter(
        (e) =>
          e.orderNumber !== order.orderNumber &&
          e.placedAt.getTime() >= since &&
          e.placedAt.getTime() <= order.placedAt.getTime() &&
          addressKey(e.thanaId, e.line1) === address &&
          basketSignature(e.lines) === basket,
      )
      .sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime())[0] ?? null
  );
}

/** What staff read on the hold. */
export const duplicateReason = (of: string, windowMinutes: number) =>
  `Possible duplicate of ${of}: same phone, address and basket within ${windowMinutes} minutes`;
