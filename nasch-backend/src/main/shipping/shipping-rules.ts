import type { Prisma, ShippingScope } from 'src/generated/prisma';
import {
  ZERO,
  add,
  isLessThan,
  money,
  multiply,
  roundMoney,
  type Money,
} from 'src/utils/money';

export interface RateFacts {
  scope: ShippingScope;
  divisionId: string | null;
  districtId: string | null;
  thanaId: string | null;
  fee: Prisma.Decimal | string | number;
  extraPerKg: Prisma.Decimal | string | number;
  freeOverSubtotal: Prisma.Decimal | string | number | null;
  isActive: boolean;
}

export interface Place {
  thanaId: string;
  districtId: string;
  divisionId: string;
}

/** Most specific live rate wins: thana > district > division > default. */
export function pickRate<T extends RateFacts>(
  rates: T[],
  place: Place,
): T | null {
  const live = rates.filter((r) => r.isActive);
  return (
    live.find((r) => r.scope === 'THANA' && r.thanaId === place.thanaId) ??
    live.find(
      (r) => r.scope === 'DISTRICT' && r.districtId === place.districtId,
    ) ??
    live.find(
      (r) => r.scope === 'DIVISION' && r.divisionId === place.divisionId,
    ) ??
    live.find((r) => r.scope === 'DEFAULT') ??
    null
  );
}

/**
 * The delivery fee: base fee, plus `extraPerKg` for each full kilogram beyond
 * the first, free at or above the rate's free threshold. Quote and charge call
 * this same function.
 */
export function deliveryFee(
  rate: RateFacts,
  subtotal: Money,
  weightGrams: number,
): Money {
  if (
    rate.freeOverSubtotal !== null &&
    !isLessThan(subtotal, rate.freeOverSubtotal)
  )
    return ZERO;
  const extraKg = Math.max(0, Math.ceil(weightGrams / 1000) - 1);
  return roundMoney(add(rate.fee, multiply(money(rate.extraPerKg), extraKg)));
}

export interface DeliverySummary {
  /** The country-wide (DEFAULT) base fee, or null when none is set. */
  standardFee: string | null;
  /** Free at or above this basket total under the DEFAULT rate. */
  freeOverSubtotal: string | null;
  /** Lowest and highest base fee over every live rate. */
  minFee: string;
  maxFee: string;
}

/**
 * What the shop charges for delivery in general, for search engines and
 * shopping feeds, which cannot know the shopper's thana. Null when no live
 * rate exists (checkout refuses then too). Base fees only: weight surcharges
 * depend on the basket.
 */
export function deliverySummary(rates: RateFacts[]): DeliverySummary | null {
  const live = rates.filter((r) => r.isActive);
  if (!live.length) return null;
  const fees = live.map((r) => roundMoney(money(r.fee)));
  const min = fees.reduce((a, b) => (b.lessThan(a) ? b : a));
  const max = fees.reduce((a, b) => (b.greaterThan(a) ? b : a));
  const standard = live.find((r) => r.scope === 'DEFAULT');
  return {
    standardFee: standard ? roundMoney(money(standard.fee)).toFixed(2) : null,
    freeOverSubtotal:
      standard?.freeOverSubtotal != null
        ? roundMoney(money(standard.freeOverSubtotal)).toFixed(2)
        : null,
    minFee: min.toFixed(2),
    maxFee: max.toFixed(2),
  };
}
