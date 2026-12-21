export const MAX_LINE_QUANTITY = 20;

export type LineProblem = 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'REDUCED';

/**
 * How many a line may hold: the per-line cap, and the stock when the variant
 * is kept in stock (`null` stock = made to order, no stock limit).
 */
export function maxFor(stock: number | null): number {
  return stock === null
    ? MAX_LINE_QUANTITY
    : Math.min(MAX_LINE_QUANTITY, stock);
}

/** Clamp a wanted quantity; report why when it had to change. */
export function fitQuantity(
  wanted: number,
  stock: number | null,
): { quantity: number; problem: LineProblem | null } {
  const max = maxFor(stock);
  if (max <= 0) return { quantity: 0, problem: 'OUT_OF_STOCK' };
  if (wanted > max) return { quantity: max, problem: 'REDUCED' };
  return { quantity: wanted, problem: null };
}

/** Merge a guest basket into an account's: same variant sums, capped by stock. */
export function mergeQuantities(
  account: { variantId: string; quantity: number }[],
  guest: { variantId: string; quantity: number }[],
  stockOf: (variantId: string) => number | null,
): { variantId: string; quantity: number }[] {
  const out = new Map<string, number>();
  for (const l of [...account, ...guest])
    out.set(l.variantId, (out.get(l.variantId) ?? 0) + l.quantity);
  return [...out].map(([variantId, quantity]) => ({
    variantId,
    quantity: Math.max(1, Math.min(quantity, maxFor(stockOf(variantId)))),
  }));
}
