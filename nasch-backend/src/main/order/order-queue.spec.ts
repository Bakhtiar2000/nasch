import {
  compareAmount,
  filterProblem,
  normalizeFilter,
  queueNameKey,
} from './order-queue';

describe('order filters and queues (D-59)', () => {
  it('keeps known, non-empty values; held only when true', () => {
    expect(
      normalizeFilter({
        status: 'CONFIRMED',
        held: false,
        searchTerm: '  ',
        paymentMethod: 'COD',
        minTotal: ' 500 ',
        pageNumber: '3',
        evil: 'x',
      }),
    ).toEqual({ status: 'CONFIRMED', paymentMethod: 'COD', minTotal: '500' });
    expect(normalizeFilter({ held: true })).toEqual({ held: true });
    expect(normalizeFilter({ held: 'true' })).toEqual({});
  });

  it('wants date ranges in order and at most a year wide', () => {
    expect(filterProblem({ from: '2026-12-01', to: '2026-12-31' })).toBeNull();
    expect(filterProblem({ from: '2026-12-31', to: '2026-12-31' })).toBeNull();
    expect(filterProblem({ from: '2026-12-31', to: '2026-12-01' })).toMatch(
      /not be after/,
    );
    expect(filterProblem({ from: '2025-12-01', to: '2026-12-01' })).toBeNull();
    expect(filterProblem({ from: '2025-11-30', to: '2026-12-01' })).toMatch(
      /at most 366/,
    );
    expect(filterProblem({ from: '2026-02-30' })).toMatch(/calendar days/);
  });

  it('compares totals exactly, never as floats', () => {
    expect(compareAmount('0.1', '0.10')).toBe(0);
    expect(compareAmount('1000', '999.99')).toBe(1);
    expect(compareAmount('999999999.99', '999999999.98')).toBe(1);
    expect(filterProblem({ minTotal: '500.5', maxTotal: '500.49' })).toMatch(
      /lowest total/,
    );
    expect(filterProblem({ minTotal: '500', maxTotal: '500.00' })).toBeNull();
  });

  it('names a queue once, whatever the spacing or case', () => {
    expect(queueNameKey('  COD   to confirm ')).toBe('cod to confirm');
  });
});
