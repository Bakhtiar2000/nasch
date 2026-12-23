import {
  money,
  roundMoney,
  type Money,
  type MoneyInput,
} from 'src/utils/money';

/**
 * Moving-average cost after receiving `quantity` at `unitCost` on top of
 * `stockBefore` units that cost `oldCost` each. With no earlier cost or no
 * stock on hand, the new unit cost is the price just paid.
 */
export function averageCost(args: {
  oldCost: MoneyInput | null;
  stockBefore: number;
  quantity: number;
  unitCost: MoneyInput;
}): Money {
  if (args.oldCost === null || args.stockBefore <= 0)
    return roundMoney(args.unitCost);
  const total = money(args.oldCost)
    .times(args.stockBefore)
    .plus(money(args.unitCost).times(args.quantity));
  return roundMoney(total.dividedBy(args.stockBefore + args.quantity));
}

/** Why a purchase line cannot be received, or null. */
export function lineProblem(
  line: {
    expiresOn?: string;
    manufacturedOn?: string;
  },
  variant:
    | { stockQuantity: number | null; trackBatches: boolean; sku: string }
    | undefined,
  today: string,
): string | null {
  if (!variant) return 'That item does not exist';
  if (variant.stockQuantity === null)
    return `${variant.sku} is made to order and has no stock to receive`;
  if (variant.trackBatches && !line.expiresOn)
    return `${variant.sku} is tracked by lot: give its expiry date`;
  if (
    line.expiresOn &&
    line.manufacturedOn &&
    line.expiresOn < line.manufacturedOn
  )
    return `${variant.sku}: expiry is before manufacture`;
  if (line.manufacturedOn && line.manufacturedOn > today)
    return `${variant.sku}: manufacture date is in the future`;
  return null;
}
