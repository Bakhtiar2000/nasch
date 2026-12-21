import {
  ZERO,
  add,
  clamp,
  isLessThan,
  max,
  min,
  money,
  multiply,
  percentageOf,
  roundMoney,
  subtract,
  sum,
  toMinorUnits,
} from './money';

/**
 * Every price in the product now goes through these functions, so each case
 * below is paired with the JS answer it replaces. The point is not that Decimal
 * works — it is that these specific sums were wrong before (F-20).
 */
describe('money', () => {
  const value = (result: { toString(): string }) => Number(result.toString());

  describe('the sums JS got wrong', () => {
    it('multiplies a price by a quantity exactly', () => {
      expect(10.1 * 3).toBe(30.299999999999997); // what the code used to do
      expect(value(multiply(10.1, 3))).toBe(30.3);
    });

    it('adds prices exactly', () => {
      expect(0.1 + 0.2).toBe(0.30000000000000004);
      expect(value(add(0.1, 0.2))).toBe(0.3);
    });

    it('sums a basket exactly', () => {
      expect(value(sum([0.1, 0.2, 0.3]))).toBe(0.6);
      expect(value(sum([]))).toBe(0);
    });

    it('takes a percentage exactly', () => {
      // The drift is in the chain, not in one operation: 30.3 × 0.15 alone is
      // exact, but the subtotal reaching it never was.
      expect((10.1 * 3 * 15) / 100).toBe(4.544999999999999);
      expect(value(percentageOf(multiply(10.1, 3), 15))).toBe(4.545);
    });
  });

  describe('rounding', () => {
    it('rounds to two places, half away from zero', () => {
      expect(value(roundMoney(4.545))).toBe(4.55);
      expect(value(roundMoney(4.544))).toBe(4.54);
      expect(value(roundMoney(2.005))).toBe(2.01);
    });

    it('leaves an already-round figure alone', () => {
      expect(value(roundMoney(100))).toBe(100);
      expect(value(roundMoney('99.99'))).toBe(99.99);
    });

    it('converts to minor units for gateway comparison', () => {
      expect(toMinorUnits(1500)).toBe(150000);
      expect(toMinorUnits(1500.1)).toBe(150010);
      // The rounding happens before the shift, so a third decimal cannot leak
      // a fraction of a paisa into the comparison.
      expect(toMinorUnits(10.005)).toBe(1001);
    });
  });

  describe('comparison and clamping', () => {
    it('picks the smaller and larger', () => {
      expect(value(min(10, 20))).toBe(10);
      expect(value(max(10, 20))).toBe(20);
      expect(value(min(0.1, 0.2))).toBe(0.1);
    });

    it('clamps into a range', () => {
      expect(value(clamp(150, 0, 100))).toBe(100);
      expect(value(clamp(-5, 0, 100))).toBe(0);
      expect(value(clamp(50, 0, 100))).toBe(50);
    });

    it('compares without floating point surprises', () => {
      expect(isLessThan(0.1 + 0.2, 0.3)).toBe(false);
      expect(isLessThan(add(0.1, 0.2), 0.3)).toBe(false);
      expect(isLessThan(299.99, 300)).toBe(true);
    });
  });

  describe('the basics', () => {
    it('subtracts exactly', () => {
      expect(value(subtract(0.3, 0.1))).toBe(0.2);
    });

    it('accepts a number, a string or a Decimal', () => {
      expect(value(money(10))).toBe(10);
      expect(value(money('10.50'))).toBe(10.5);
      expect(value(money(money(10.5)))).toBe(10.5);
      expect(value(ZERO)).toBe(0);
    });
  });

  describe('a whole order, priced', () => {
    it('agrees with the arithmetic a person would do by hand', () => {
      // 3 × 10.10 = 30.30, less 15 % (4.545 → 4.55), plus 60.00 shipping.
      const subtotal = multiply(10.1, 3);
      const discount = roundMoney(percentageOf(subtotal, 15));
      const total = roundMoney(subtotal.minus(discount).plus(money(60)));

      expect(value(subtotal)).toBe(30.3);
      expect(value(discount)).toBe(4.55);
      expect(value(total)).toBe(85.75);

      // The same sum in doubles lands a hundredth of a taka away.
      const naive = 10.1 * 3 - (10.1 * 3 * 15) / 100 + 60;
      expect(naive).not.toBe(85.75);
    });
  });
});
