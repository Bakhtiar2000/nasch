import { money } from 'src/utils/money';
import { quoteMismatch, quoteRef, quoteTotals } from './quote-rules';

describe('quote rules (D-103)', () => {
  it('rounds the bulk discount once, on the subtotal', () => {
    const t = quoteTotals(['333.33', '333.33', '333.33'], 7);
    expect(t.subtotal.toFixed(2)).toBe('999.99');
    expect(t.discount.toFixed(2)).toBe('70.00');
    expect(t.total.toFixed(2)).toBe('929.99');
    expect(quoteTotals(['500'], 0).discount.toFixed(2)).toBe('0.00');
  });

  it('names the first line that no longer matches', () => {
    const quoted = [
      { variantId: 'a', quantity: 50, unitPrice: '300.00' },
      { variantId: 'b', quantity: 10, unitPrice: '120.00' },
    ];
    const priced = (aPrice: string, bQty = 10) => [
      {
        variantId: 'a',
        quantity: 50,
        unitPrice: money(aPrice),
        name: 'Truffles',
      },
      {
        variantId: 'b',
        quantity: bQty,
        unitPrice: money('120'),
        name: 'Cookies',
      },
    ];
    expect(quoteMismatch(quoted, priced('300'))).toBeNull();
    expect(quoteMismatch(quoted, priced('320'))).toBe('Truffles');
    expect(quoteMismatch(quoted, priced('300', 9))).toBe('Cookies');
    expect(quoteMismatch(quoted, priced('300').slice(0, 1))).toBe('Truffles');
  });

  it('refers to quotes as Q-n', () => expect(quoteRef(12)).toBe('Q-12'));
});
