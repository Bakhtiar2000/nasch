import {
  ZERO,
  clamp,
  lineTotal,
  money,
  roundMoney,
  subtract,
  sum,
  type Money,
  type MoneyInput,
} from 'src/utils/money';

export type Reason =
  | 'DAMAGED'
  | 'WRONG_ITEM'
  | 'NOT_AS_DESCRIBED'
  | 'CHANGED_MIND'
  | 'DELIVERY_FAILED';

/** The shop got it wrong: perishables may come back and the delivery fee is refundable. */
export const SHOP_FAULT: readonly Reason[] = ['DAMAGED', 'WRONG_ITEM'];

export type Ineligible =
  'PERISHABLE' | 'WINDOW_CLOSED' | 'NOT_DELIVERED' | 'STAFF_ONLY';

export const INELIGIBLE_MESSAGE: Record<Ineligible, string> = {
  PERISHABLE:
    'Cakes and other made-to-order items can only be returned if they arrived damaged or were the wrong item',
  WINDOW_CLOSED: 'The return window for this order has closed',
  NOT_DELIVERED: 'A return can be requested once the order is delivered',
  STAFF_ONLY: 'Only the shop can record a failed delivery',
};

/**
 * May this customer return these lines for this reason? Pure: the caller
 * passes the facts. Staff may open any return; their only limit is status.
 */
export function customerEligibility(args: {
  reason: Reason;
  perishableLines: boolean;
  deliveredAt: Date | null;
  now: Date;
  windowDays: number;
}): Ineligible | null {
  if (args.reason === 'DELIVERY_FAILED') return 'STAFF_ONLY';
  if (!args.deliveredAt) return 'NOT_DELIVERED';
  const shopFault = SHOP_FAULT.includes(args.reason);
  if (args.perishableLines && !shopFault) return 'PERISHABLE';
  const closes = args.deliveredAt.getTime() + args.windowDays * 86_400_000;
  if (args.now.getTime() > closes) return 'WINDOW_CLOSED';
  return null;
}

/**
 * What a return refunds: the price paid for the returned units, less their
 * share of any order discount, plus the delivery fee only when the shop was at
 * fault and asked to, never more than was paid and not yet refunded.
 */
export function refundAmount(args: {
  lines: { unitPrice: MoneyInput; quantity: number }[];
  orderSubtotal: MoneyInput;
  orderDiscount: MoneyInput;
  deliveryFee: MoneyInput;
  includeDelivery: boolean;
  paid: MoneyInput;
  alreadyRefunded: MoneyInput;
}): Money {
  const goods = sum(args.lines.map((l) => lineTotal(l.unitPrice, l.quantity)));
  const subtotal = money(args.orderSubtotal);
  const share = subtotal.isZero()
    ? ZERO
    : roundMoney(money(args.orderDiscount).times(goods).dividedBy(subtotal));
  let amount = subtract(goods, share);
  if (args.includeDelivery) amount = amount.plus(money(args.deliveryFee));
  const room = subtract(args.paid, args.alreadyRefunded);
  return roundMoney(clamp(amount, 0, money(room).isNegative() ? 0 : room));
}

/** Days of shelf life at or under which a product counts as perishable. */
export const PERISHABLE_SHELF_DAYS = 14;

/** Made-to-order goods and short-life goods are perishable: never re-sold once they left. */
export function isPerishable(p: {
  fulfilmentMode: string;
  shelfLifeDays: number | null;
}): boolean {
  return (
    p.fulfilmentMode === 'MADE_TO_ORDER' ||
    (p.shelfLifeDays !== null && p.shelfLifeDays <= PERISHABLE_SHELF_DAYS)
  );
}
