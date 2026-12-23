import {
  customerEligibility,
  refundAmount,
  isPerishable,
} from './return-rules';

const delivered = new Date('2026-12-20T10:00:00Z');
const base = {
  reason: 'CHANGED_MIND' as const,
  perishableLines: false,
  deliveredAt: delivered,
  now: new Date('2026-12-22T10:00:00Z'),
  windowDays: 7,
};

describe('customerEligibility', () => {
  it('allows a packaged item inside the window', () => {
    expect(customerEligibility(base)).toBeNull();
  });
  it('refuses a cake unless the shop was at fault', () => {
    expect(customerEligibility({ ...base, perishableLines: true })).toBe(
      'PERISHABLE',
    );
    expect(
      customerEligibility({
        ...base,
        perishableLines: true,
        reason: 'DAMAGED',
      }),
    ).toBeNull();
  });
  it('closes after the window', () => {
    expect(
      customerEligibility({ ...base, now: new Date('2026-12-28T10:00:01Z') }),
    ).toBe('WINDOW_CLOSED');
  });
  it('needs a delivery, and leaves failed deliveries to staff', () => {
    expect(customerEligibility({ ...base, deliveredAt: null })).toBe(
      'NOT_DELIVERED',
    );
    expect(customerEligibility({ ...base, reason: 'DELIVERY_FAILED' })).toBe(
      'STAFF_ONLY',
    );
  });
});

describe('refundAmount', () => {
  const order = {
    orderSubtotal: '1000',
    orderDiscount: '100',
    deliveryFee: '120',
    paid: '1020',
    alreadyRefunded: '0',
  };
  it('refunds the price paid less the discount share', () => {
    const r = refundAmount({
      ...order,
      lines: [{ unitPrice: '250', quantity: 2 }],
      includeDelivery: false,
    });
    expect(r.toString()).toBe('450'); // 500 − 10 % of 500
  });
  it('adds delivery only when asked', () => {
    const r = refundAmount({
      ...order,
      lines: [{ unitPrice: '1000', quantity: 1 }],
      includeDelivery: true,
    });
    expect(r.toString()).toBe('1020');
  });
  it('never refunds more than paid less earlier refunds', () => {
    const r = refundAmount({
      ...order,
      alreadyRefunded: '900',
      lines: [{ unitPrice: '1000', quantity: 1 }],
      includeDelivery: true,
    });
    expect(r.toString()).toBe('120');
  });
  it('is zero when nothing was paid (cash on delivery refused)', () => {
    const r = refundAmount({
      ...order,
      paid: '0',
      lines: [{ unitPrice: '1000', quantity: 1 }],
      includeDelivery: false,
    });
    expect(r.toString()).toBe('0');
  });
  it('rounds the discount share once', () => {
    const r = refundAmount({
      ...order,
      orderSubtotal: '300',
      orderDiscount: '10',
      paid: '410',
      lines: [{ unitPrice: '100', quantity: 1 }],
      includeDelivery: false,
    });
    expect(r.toString()).toBe('96.67'); // 100 − 3.33
  });
});

describe('isPerishable', () => {
  it('treats made-to-order and short shelf life as perishable', () => {
    expect(
      isPerishable({ fulfilmentMode: 'MADE_TO_ORDER', shelfLifeDays: null }),
    ).toBe(true);
    expect(isPerishable({ fulfilmentMode: 'STOCKED', shelfLifeDays: 5 })).toBe(
      true,
    );
    expect(
      isPerishable({ fulfilmentMode: 'STOCKED', shelfLifeDays: 180 }),
    ).toBe(false);
    expect(
      isPerishable({ fulfilmentMode: 'STOCKED', shelfLifeDays: null }),
    ).toBe(false);
  });
});
