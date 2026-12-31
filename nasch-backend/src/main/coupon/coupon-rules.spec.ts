import { money } from 'src/utils/money';
import {
  couponCustomer,
  evaluateCoupon,
  sameCustomer,
  type CouponFacts,
} from './coupon-rules';

const base: CouponFacts = {
  code: 'EID10',
  type: 'PERCENT',
  value: 10,
  minSubtotal: null,
  maxDiscount: null,
  startsAt: null,
  endsAt: null,
  usageLimit: null,
  usedCount: 0,
  perCustomerLimit: null,
  isActive: true,
};
const now = new Date('2026-12-22T06:00:00Z');
const run = (over: Partial<CouponFacts>, subtotal = '1000', uses = 0) =>
  evaluateCoupon({ ...base, ...over }, money(subtotal), now, uses);

describe('evaluateCoupon', () => {
  it('takes a percentage, rounded once', () => {
    const r = run({ value: 15 }, '10.10');
    expect(r.ok && r.discount.toString()).toBe('1.52'); // 1.515 → 1.52
  });
  it('caps a percentage at maxDiscount', () => {
    const r = run({ maxDiscount: 50 });
    expect(r.ok && r.discount.toString()).toBe('50');
  });
  it('never discounts more than the subtotal', () => {
    const r = run({ type: 'FIXED', value: 500 }, '120');
    expect(r.ok && r.discount.toString()).toBe('120');
  });
  it('free delivery costs nothing off the goods', () => {
    const r = run({ type: 'FREE_DELIVERY' });
    expect(r).toMatchObject({ ok: true, freeDelivery: true });
    expect(r.ok && r.discount.toString()).toBe('0');
  });
  it.each([
    [{ isActive: false }, 'NOT_ACTIVE'],
    [{ startsAt: new Date('2026-12-23T00:00:00Z') }, 'NOT_STARTED'],
    [{ endsAt: new Date('2026-12-21T00:00:00Z') }, 'EXPIRED'],
    [{ usageLimit: 5, usedCount: 5 }, 'USED_UP'],
    [{ minSubtotal: 2000 }, 'MINIMUM_NOT_MET'],
  ])('refuses %j as %s', (over, reason) => {
    expect(run(over)).toEqual({ ok: false, reason });
  });
  it('refuses a customer past their own limit', () => {
    expect(run({ perCustomerLimit: 1 }, '1000', 1)).toEqual({
      ok: false,
      reason: 'ALREADY_USED',
    });
    expect(run({ perCustomerLimit: 2 }, '1000', 1).ok).toBe(true);
  });
  it('accepts a minimum exactly met', () => {
    expect(run({ minSubtotal: 1000 }).ok).toBe(true);
  });
});

describe('same customer (D-94)', () => {
  it('hashes phone and address, and matches any shared detail', () => {
    const who = couponCustomer({
      userId: 'u1',
      phone: '+8801712345678',
      thanaId: 't1',
      line1: 'House 12, Road 5',
      visitorKey: 'v1',
    });
    expect(who.phoneKey).toMatch(/^[0-9a-f]{32}$/);
    expect(who.addressKey).toBe(
      couponCustomer({ thanaId: 't1', line1: 'house 12 road 5.' }).addressKey,
    );
    expect(JSON.stringify(who)).not.toContain('Road');
    expect(sameCustomer(who)).toEqual([
      { userId: 'u1' },
      { phoneKey: who.phoneKey },
      { guestKey: who.phoneKey },
      { addressKey: who.addressKey },
      { visitorKey: 'v1' },
    ]);
  });

  it('knows nobody when nothing is given', () => {
    expect(sameCustomer(couponCustomer({}))).toBeNull();
    expect(sameCustomer(couponCustomer({ userId: 'u' }))).toEqual([
      { userId: 'u' },
    ]);
  });
});
