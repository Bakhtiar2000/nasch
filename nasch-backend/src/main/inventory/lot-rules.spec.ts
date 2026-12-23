import {
  daysLeft,
  isExpired,
  planSale,
  planShrink,
  type LotRow,
} from './lot-rules';

const at = (n: number) => new Date(2026, 0, n);
const lot = (
  id: string,
  remaining: number,
  expiresOn: string | null,
  day = 1,
): LotRow => ({
  id,
  remaining,
  expiresOn,
  createdAt: at(day),
});
const today = '2026-12-22';

describe('planSale (FEFO)', () => {
  const lots = [
    lot('late', 5, '2027-03-01'),
    lot('soon', 2, '2026-12-30'),
    lot('none', 4, null),
    lot('gone', 9, '2026-12-21'),
    lot('soon-newer', 3, '2026-12-30', 5),
  ];
  it('takes the soonest expiry first, oldest lot on a tie, no-expiry last', () => {
    expect(planSale(lots, 6, 0, today)).toEqual({
      takes: [
        { batchId: 'soon', quantity: 2 },
        { batchId: 'soon-newer', quantity: 3 },
        { batchId: 'late', quantity: 1 },
      ],
      fromUnbatched: 0,
    });
    expect(planSale(lots, 13, 0, today)?.takes.at(-1)).toEqual({
      batchId: 'none',
      quantity: 3,
    });
  });
  it('never sells an expired lot, and sells on the expiry day itself', () => {
    expect(planSale(lots, 15, 0, today)).toBeNull();
    expect(planSale([lot('d', 1, today)], 1, 0, today)?.takes).toEqual([
      { batchId: 'd', quantity: 1 },
    ]);
  });
  it('falls back to stock that is in no lot', () => {
    expect(planSale([lot('a', 1, '2027-01-01')], 3, 2, today)).toEqual({
      takes: [{ batchId: 'a', quantity: 1 }],
      fromUnbatched: 2,
    });
    expect(planSale([lot('a', 1, '2027-01-01')], 4, 2, today)).toBeNull();
    expect(planSale([], 2, 2, today)).toEqual({ takes: [], fromUnbatched: 2 });
  });
});

describe('planShrink', () => {
  it('removes nothing while stock still covers the lots', () => {
    expect(planShrink([lot('a', 3, null)], 3, today)).toEqual([]);
    expect(planShrink([lot('a', 3, null)], 10, today)).toEqual([]);
  });
  it('takes expired lots first, then the soonest to expire', () => {
    expect(
      planShrink(
        [
          lot('late', 5, '2027-03-01'),
          lot('gone', 2, '2026-12-01'),
          lot('soon', 2, '2027-01-01'),
        ],
        4,
        today,
      ),
    ).toEqual([
      { batchId: 'gone', quantity: 2 },
      { batchId: 'soon', quantity: 2 },
      { batchId: 'late', quantity: 1 },
    ]);
  });
  it('empties every lot when stock reaches zero', () => {
    expect(
      planShrink([lot('a', 2, null), lot('b', 1, null)], 0, today),
    ).toHaveLength(2);
  });
});

describe('expiry helpers', () => {
  it('counts days and knows what has expired', () => {
    expect(daysLeft('2026-12-25', today)).toBe(3);
    expect(daysLeft('2026-12-20', today)).toBe(-2);
    expect(isExpired({ expiresOn: '2026-12-21' }, today)).toBe(true);
    expect(isExpired({ expiresOn: today }, today)).toBe(false);
    expect(isExpired({ expiresOn: null }, today)).toBe(false);
  });
});
