import {
  money,
  percentageOf,
  roundMoney,
  subtract,
  sum,
  type Money,
  type MoneyInput,
} from 'src/utils/money';

export const MAX_QUOTE_DISCOUNT = 50;
export const DEFAULT_VALID_DAYS = 14;
export const MAX_VALID_DAYS = 60;

export const quoteRef = (n: number) => `Q-${n}`;

/** A quote's money: lines as priced, the bulk discount rounded once. */
export function quoteTotals(lineTotals: MoneyInput[], percent: number) {
  const subtotal = sum(lineTotals);
  const discount = roundMoney(percentageOf(subtotal, percent));
  return { subtotal, discount, total: subtract(subtotal, discount) };
}

export interface QuotedLine {
  variantId: string;
  quantity: number;
  unitPrice: MoneyInput;
}

/**
 * The first line whose price or quantity is not what the quote says, by the
 * name the pricing service gave it; null when the order matches the quote.
 */
export function quoteMismatch(
  quoted: QuotedLine[],
  priced: {
    variantId: string;
    quantity: number;
    unitPrice: Money;
    name: string;
  }[],
): string | null {
  if (quoted.length !== priced.length) return priced[0]?.name ?? 'An item';
  const byId = new Map(quoted.map((q) => [q.variantId, q]));
  for (const p of priced) {
    const q = byId.get(p.variantId);
    if (
      !q ||
      q.quantity !== p.quantity ||
      !money(q.unitPrice).equals(p.unitPrice)
    )
      return p.name;
  }
  return null;
}
