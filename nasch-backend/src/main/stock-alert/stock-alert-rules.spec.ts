import { alertProblem, firstName, productUrl } from './stock-alert-rules';

const v = (
  stockQuantity: number | null,
  status = 'ACTIVE',
  product = 'ACTIVE',
) => ({
  status,
  stockQuantity,
  product: { status: product },
});

describe('alertProblem', () => {
  it('allows an alert only for a live, tracked variant that has run out', () => {
    expect(alertProblem(v(0))).toBeNull();
    expect(alertProblem(v(3))).toBe('in-stock');
    expect(alertProblem(v(null))).toBe('not-tracked');
    expect(alertProblem(v(0, 'ARCHIVED'))).toBe('not-found');
    expect(alertProblem(v(0, 'ACTIVE', 'DRAFT'))).toBe('not-found');
    expect(alertProblem(null)).toBe('not-found');
  });
});

describe('productUrl', () => {
  it('leaves Bengali unprefixed and prefixes English', () => {
    expect(productUrl('https://nasch.example/', 'bn', 'truffles')).toBe(
      'https://nasch.example/product/truffles',
    );
    expect(productUrl('https://nasch.example', 'en', 'truffles')).toBe(
      'https://nasch.example/en/product/truffles',
    );
  });
});

describe('firstName', () => {
  it('takes the first word', () => {
    expect(firstName('  Nadia  Karim ')).toBe('Nadia');
  });
});
