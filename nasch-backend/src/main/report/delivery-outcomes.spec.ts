import { rollUp, type OutcomeRow } from './delivery-outcomes';

const row = (o: Partial<OutcomeRow>): OutcomeRow => ({
  district: 'Dhaka',
  risk: 'LOW',
  repeat: false,
  method: 'COD',
  outcome: 'DELIVERED',
  orders: 1,
  value: '1000.00',
  ...o,
});

describe('delivery outcomes roll-up (D-95)', () => {
  const rows = [
    row({ orders: 6 }),
    row({ outcome: 'FAILED', orders: 2, value: '1500.50', risk: 'HIGH' }),
    row({ outcome: 'OPEN', orders: 1 }),
    row({ district: 'Chattogram', repeat: true, orders: 3 }),
    row({
      district: 'Chattogram',
      outcome: 'FAILED',
      risk: 'NONE',
      method: 'BKASH',
      value: '400',
    }),
  ];
  const r = rollUp(rows);

  it('counts each outcome and leaves open parcels out of the failure rate', () => {
    expect(r.totals).toMatchObject({
      dispatched: 13,
      delivered: 9,
      failed: 3,
      open: 1,
      failureRate: 25, // 3 of 12 decided
    });
    expect(r.totals.failedValue.toFixed(2)).toBe('1900.50'); // Decimal, no float
  });

  it('splits by district (most failures first), risk band, customer and payment', () => {
    expect(r.byDistrict.map((g) => [g.key, g.failed, g.dispatched])).toEqual([
      ['Dhaka', 2, 9],
      ['Chattogram', 1, 4],
    ]);
    expect(r.byRisk.map((g) => [g.label, g.failureRate])).toEqual([
      ['High risk', 100],
      ['Low risk', 0],
      ['Not scored', 100],
    ]);
    expect(r.byCustomer.map((g) => [g.label, g.dispatched])).toEqual([
      ['First order', 10],
      ['Ordered before', 3],
    ]);
    expect(r.byPayment.map((g) => g.label)).toEqual([
      'Cash on delivery',
      'bKash',
    ]);
  });

  it('has no rate before anything is decided', () => {
    expect(rollUp([row({ outcome: 'OPEN' })]).totals.failureRate).toBeNull();
    expect(rollUp([]).totals).toMatchObject({
      dispatched: 0,
      failureRate: null,
    });
  });
});
