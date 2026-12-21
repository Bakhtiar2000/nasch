import { Prisma } from 'src/generated/prisma';

/**
 * Money arithmetic.
 *
 * Prices are `Decimal` in the database and were being pulled into JS numbers to
 * add up — which is why `10.1 × 3` came out as `30.299999999999997` and a 15 %
 * coupon on it drifted a hundredth of a taka (F-20). Every calculation that
 * ends up in a money column goes through here instead.
 *
 * `Prisma.Decimal` is decimal.js: exact for the decimal fractions money is made
 * of, and the same type the columns already hold, so nothing is converted on the
 * way in or out.
 */

export type Money = Prisma.Decimal;
export type MoneyInput = Prisma.Decimal | number | string;

/** Two decimal places — BDT, and every other currency this product may add. */
const SCALE = 2;

export const money = (value: MoneyInput = 0): Money =>
  new Prisma.Decimal(value);

export const ZERO: Money = money(0);

export const add = (a: MoneyInput, b: MoneyInput): Money =>
  money(a).plus(money(b));

export const subtract = (a: MoneyInput, b: MoneyInput): Money =>
  money(a).minus(money(b));

/** A price times a whole number of units. */
export const multiply = (amount: MoneyInput, quantity: number): Money =>
  money(amount).times(quantity);

/**
 * What one basket or order line costs: `unitPrice` is for `pricePer` of the
 * line's units (D-39). A line sold by the piece has `pricePer` 1 and is the
 * exact product, unchanged. A line sold by measure — ৳135 per 1 000 g,
 * 333 g of it — is rounded here, once: its total is stored on the order line
 * and shown on the receipt, so it is a boundary in the F-20 sense, and the
 * order's subtotal is the sum of what each line says.
 */
export const lineTotal = (
  unitPrice: MoneyInput,
  quantity: number,
  pricePer = 1,
): Money =>
  pricePer === 1
    ? multiply(unitPrice, quantity)
    : roundMoney(money(unitPrice).times(quantity).dividedBy(pricePer));

export const sum = (values: MoneyInput[]): Money =>
  values.reduce<Money>((total, value) => total.plus(money(value)), ZERO);

export const min = (a: MoneyInput, b: MoneyInput): Money => {
  const left = money(a);
  const right = money(b);
  return left.lessThan(right) ? left : right;
};

export const max = (a: MoneyInput, b: MoneyInput): Money => {
  const left = money(a);
  const right = money(b);
  return left.greaterThan(right) ? left : right;
};

export const clamp = (
  value: MoneyInput,
  lower: MoneyInput,
  upper: MoneyInput,
): Money => max(lower, min(value, upper));

export const isLessThan = (a: MoneyInput, b: MoneyInput): boolean =>
  money(a).lessThan(money(b));

/**
 * A percentage of an amount.
 *
 * Deliberately **not** rounded here: rounding every intermediate step
 * compounds the error it is meant to prevent. Round once, at the point the
 * figure is stored or shown.
 */
export const percentageOf = (amount: MoneyInput, percent: MoneyInput): Money =>
  money(amount).times(money(percent)).dividedBy(100);

/**
 * Round to the currency's scale, half away from zero — what a person does by
 * hand, and what invoices are expected to show.
 */
export const roundMoney = (value: MoneyInput): Money =>
  money(value).toDecimalPlaces(SCALE, Prisma.Decimal.ROUND_HALF_UP);

/** For display and for comparing against a gateway's reported amount. */
export const toMinorUnits = (value: MoneyInput): number =>
  roundMoney(value).times(100).toNumber();
