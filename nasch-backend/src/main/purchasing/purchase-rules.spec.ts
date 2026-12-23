import { averageCost, lineProblem } from './purchase-rules';

describe('averageCost', () => {
  it('weights old and new by units', () => {
    expect(
      averageCost({
        oldCost: 100,
        stockBefore: 10,
        quantity: 10,
        unitCost: 120,
      }).toString(),
    ).toBe('110');
    expect(
      averageCost({
        oldCost: '99.99',
        stockBefore: 3,
        quantity: 1,
        unitCost: '100.02',
      }).toString(),
    ).toBe('100');
  });
  it('uses the price paid with no earlier cost or no stock', () => {
    expect(
      averageCost({
        oldCost: null,
        stockBefore: 5,
        quantity: 2,
        unitCost: 80,
      }).toString(),
    ).toBe('80');
    expect(
      averageCost({
        oldCost: 50,
        stockBefore: 0,
        quantity: 2,
        unitCost: 80,
      }).toString(),
    ).toBe('80');
  });
});

describe('lineProblem', () => {
  const today = '2026-12-22';
  const v = { stockQuantity: 4, trackBatches: false, sku: 'TR-1' };
  it('accepts a plain line', () => {
    expect(lineProblem({}, v, today)).toBeNull();
  });
  it('refuses missing, made-to-order and undated tracked items', () => {
    expect(lineProblem({}, undefined, today)).toMatch(/does not exist/);
    expect(lineProblem({}, { ...v, stockQuantity: null }, today)).toMatch(
      /made to order/,
    );
    expect(lineProblem({}, { ...v, trackBatches: true }, today)).toMatch(
      /expiry/,
    );
    expect(
      lineProblem(
        { expiresOn: '2027-01-01' },
        { ...v, trackBatches: true },
        today,
      ),
    ).toBeNull();
  });
  it('refuses impossible dates', () => {
    expect(
      lineProblem(
        { manufacturedOn: '2026-12-20', expiresOn: '2026-12-01' },
        v,
        today,
      ),
    ).toMatch(/before manufacture/);
    expect(lineProblem({ manufacturedOn: '2026-12-23' }, v, today)).toMatch(
      /future/,
    );
  });
});
