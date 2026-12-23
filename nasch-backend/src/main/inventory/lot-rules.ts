/**
 * Lot (batch) rules, pure. The ledger (lot-ledger.ts) feeds them rows and
 * applies the result inside the stock transaction.
 */
export interface LotRow {
  id: string;
  remaining: number;
  expiresOn: string | null; // YYYY-MM-DD
  createdAt: Date;
}

export interface Take {
  batchId: string;
  quantity: number;
}

const byExpiry = (a: LotRow, b: LotRow) => {
  if (a.expiresOn !== b.expiresOn) {
    if (a.expiresOn === null) return 1;
    if (b.expiresOn === null) return -1;
    return a.expiresOn < b.expiresOn ? -1 : 1;
  }
  return a.createdAt.getTime() - b.createdAt.getTime();
};

/** A lot may be sold through the last day printed on it. */
export const isExpired = (lot: Pick<LotRow, 'expiresOn'>, today: string) =>
  lot.expiresOn !== null && lot.expiresOn < today;

/**
 * First-expiry-first-out for a sale of `quantity`. Expired lots are never
 * sold; what the lots cannot cover comes from stock that is in no lot
 * (`unbatched`). Null when even that is not enough: the units that exist are
 * expired, so the sale must not go through.
 */
export function planSale(
  lots: readonly LotRow[],
  quantity: number,
  unbatched: number,
  today: string,
): { takes: Take[]; fromUnbatched: number } | null {
  const takes: Take[] = [];
  let left = quantity;
  for (const lot of lots
    .filter((l) => l.remaining > 0 && !isExpired(l, today))
    .sort(byExpiry)) {
    if (left === 0) break;
    const n = Math.min(left, lot.remaining);
    takes.push({ batchId: lot.id, quantity: n });
    left -= n;
  }
  if (left > Math.max(0, unbatched)) return null;
  return { takes, fromUnbatched: left };
}

/**
 * When stock falls below what the lots hold (a count came up short, units were
 * written down), take the difference out of the lots: expired ones first, then
 * the soonest to expire — the units most likely to have gone.
 */
export function planShrink(
  lots: readonly LotRow[],
  newStock: number,
  today: string,
): Take[] {
  const total = lots.reduce((n, l) => n + l.remaining, 0);
  let excess = total - Math.max(0, newStock);
  if (excess <= 0) return [];
  const order = [
    ...lots.filter((l) => isExpired(l, today)).sort(byExpiry),
    ...lots.filter((l) => !isExpired(l, today)).sort(byExpiry),
  ];
  const takes: Take[] = [];
  for (const lot of order) {
    if (excess === 0) break;
    const n = Math.min(excess, lot.remaining);
    if (n > 0) takes.push({ batchId: lot.id, quantity: n });
    excess -= n;
  }
  return takes;
}

/** Whole days from `today` to a lot's expiry (negative once expired). */
export const daysLeft = (expiresOn: string, today: string) =>
  Math.round(
    (Date.parse(`${expiresOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
