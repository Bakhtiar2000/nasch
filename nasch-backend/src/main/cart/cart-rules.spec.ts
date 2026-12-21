import { fitQuantity, mergeQuantities } from './cart-rules';

describe('fitQuantity', () => {
  it('keeps a quantity that fits', () => {
    expect(fitQuantity(3, 10)).toEqual({ quantity: 3, problem: null });
  });
  it('reduces to stock', () => {
    expect(fitQuantity(8, 5)).toEqual({ quantity: 5, problem: 'REDUCED' });
  });
  it('flags a sold-out line', () => {
    expect(fitQuantity(1, 0)).toEqual({ quantity: 0, problem: 'OUT_OF_STOCK' });
  });
  it('caps made-to-order lines at the per-line limit', () => {
    expect(fitQuantity(99, null)).toEqual({ quantity: 20, problem: 'REDUCED' });
  });
});

describe('mergeQuantities', () => {
  it('sums the same variant and caps by stock', () => {
    const r = mergeQuantities(
      [{ variantId: 'a', quantity: 3 }],
      [
        { variantId: 'a', quantity: 4 },
        { variantId: 'b', quantity: 1 },
      ],
      (id) => (id === 'a' ? 5 : null),
    );
    expect(r).toEqual([
      { variantId: 'a', quantity: 5 },
      { variantId: 'b', quantity: 1 },
    ]);
  });
});
