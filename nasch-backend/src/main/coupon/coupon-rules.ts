import { createHash } from 'crypto';
import type { Prisma } from 'src/generated/prisma';
import { addressKey } from 'src/main/order/order-duplicates';
import {
  ZERO,
  clamp,
  isLessThan,
  min,
  money,
  percentageOf,
  roundMoney,
  type Money,
} from 'src/utils/money';

export type CouponKind = 'PERCENT' | 'FIXED' | 'FREE_DELIVERY';

export interface CouponFacts {
  code: string;
  type: CouponKind;
  value: Prisma.Decimal | string | number;
  minSubtotal: Prisma.Decimal | string | number | null;
  maxDiscount: Prisma.Decimal | string | number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  usedCount: number;
  perCustomerLimit: number | null;
  isActive: boolean;
}

export type CouponRefusal =
  | 'NOT_ACTIVE'
  | 'NOT_STARTED'
  | 'EXPIRED'
  | 'USED_UP'
  | 'ALREADY_USED'
  | 'MINIMUM_NOT_MET';

export const COUPON_REFUSAL_MESSAGE: Record<CouponRefusal, string> = {
  NOT_ACTIVE: 'This coupon is not available',
  NOT_STARTED: 'This coupon is not valid yet',
  EXPIRED: 'This coupon has expired',
  USED_UP: 'This coupon has been fully used',
  ALREADY_USED: 'You have already used this coupon',
  MINIMUM_NOT_MET: 'Your order is below the minimum for this coupon',
};

export type CouponResult =
  | { ok: true; discount: Money; freeDelivery: boolean }
  | { ok: false; reason: CouponRefusal };

/**
 * What a coupon does to a basket. The discount never exceeds the subtotal, and
 * a percentage is rounded once, here. `customerUses` is how often this
 * customer (account, or guest phone) has already redeemed it.
 */
export function evaluateCoupon(
  coupon: CouponFacts,
  subtotal: Money,
  now: Date,
  customerUses: number,
): CouponResult {
  if (!coupon.isActive) return { ok: false, reason: 'NOT_ACTIVE' };
  if (coupon.startsAt && now < coupon.startsAt)
    return { ok: false, reason: 'NOT_STARTED' };
  if (coupon.endsAt && now > coupon.endsAt)
    return { ok: false, reason: 'EXPIRED' };
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
    return { ok: false, reason: 'USED_UP' };
  if (
    coupon.perCustomerLimit !== null &&
    customerUses >= coupon.perCustomerLimit
  )
    return { ok: false, reason: 'ALREADY_USED' };
  if (coupon.minSubtotal !== null && isLessThan(subtotal, coupon.minSubtotal))
    return { ok: false, reason: 'MINIMUM_NOT_MET' };

  if (coupon.type === 'FREE_DELIVERY')
    return { ok: true, discount: ZERO, freeDelivery: true };

  let discount =
    coupon.type === 'PERCENT'
      ? roundMoney(percentageOf(subtotal, coupon.value))
      : roundMoney(money(coupon.value));
  if (coupon.maxDiscount !== null) discount = min(discount, coupon.maxDiscount);
  discount = clamp(discount, 0, subtotal);
  return { ok: true, discount, freeDelivery: false };
}

/**
 * Who is redeeming, for a per-customer limit (M-61, D-94): any one of these
 * matching an earlier redemption counts as the same customer. A new account,
 * a different phone or a guest checkout does not reset the limit while the
 * delivery address or the browser is the same.
 */
export interface CouponCustomer {
  userId?: string | null;
  /** E.164, for a referral code's first-order and own-code checks (D-105). Never stored. */
  phone?: string | null;
  /** `customerKey(E.164 phone)`; equals the legacy guest key for guests. */
  phoneKey?: string | null;
  /** `customerKey(addressKey(thana, street))`. */
  addressKey?: string | null;
  /** The analytics visitor key (already an HMAC, D-53). */
  visitorKey?: string | null;
}

/** Phone and address are stored hashed (sha256 hex, first 32 characters). */
export const customerKey = (value: string) =>
  createHash('sha256').update(value).digest('hex').slice(0, 32);

export function couponCustomer(c: {
  userId?: string | null;
  phone?: string | null;
  thanaId?: string | null;
  line1?: string | null;
  visitorKey?: string | null;
}): CouponCustomer {
  return {
    userId: c.userId ?? null,
    phone: c.phone ?? null,
    phoneKey: c.phone ? customerKey(c.phone) : null,
    addressKey:
      c.thanaId && c.line1 ? customerKey(addressKey(c.thanaId, c.line1)) : null,
    visitorKey: c.visitorKey ?? null,
  };
}

/** The redemptions that belong to this customer: null when nothing is known. */
export function sameCustomer(
  who: CouponCustomer,
): Prisma.CouponRedemptionWhereInput[] | null {
  const any: Prisma.CouponRedemptionWhereInput[] = [];
  if (who.userId) any.push({ userId: who.userId });
  if (who.phoneKey)
    any.push({ phoneKey: who.phoneKey }, { guestKey: who.phoneKey });
  if (who.addressKey) any.push({ addressKey: who.addressKey });
  if (who.visitorKey) any.push({ visitorKey: who.visitorKey });
  return any.length ? any : null;
}
