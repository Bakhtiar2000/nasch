import { ORDER_SORTS, orderByOf } from './order-sort';

describe('orderByOf', () => {
  it('sorts newest first unless asked, with a tie-breaker on every sort', () => {
    expect(orderByOf(undefined)[0]).toEqual({ placedAt: 'desc' });
    for (const s of ORDER_SORTS) {
      const by = orderByOf(s);
      expect(by[by.length - 1]).toHaveProperty('orderNumber');
    }
  });

  it('sorts by total both ways', () => {
    expect(orderByOf('totalHigh')[0]).toEqual({ total: 'desc' });
    expect(orderByOf('totalLow')[0]).toEqual({ total: 'asc' });
    expect(orderByOf('oldest')[0]).toEqual({ placedAt: 'asc' });
  });
});
