import { productOrderBy } from './product.service';

describe('productOrderBy', () => {
  it('sorts newest first unless asked, always with a tie-breaker', () => {
    expect(productOrderBy(undefined)).toEqual([
      { createdAt: 'desc' },
      { id: 'asc' },
    ]);
    expect(productOrderBy('oldest')[0]).toEqual({ createdAt: 'asc' });
    expect(productOrderBy('updated')[0]).toEqual({ updatedAt: 'desc' });
    expect(productOrderBy('name')[0]).toEqual({ slug: 'asc' });
  });
});
