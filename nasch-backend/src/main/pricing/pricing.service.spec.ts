import { PricingService } from './pricing.service';

describe('PricingService', () => {
  const svc = new PricingService();
  it('prices exactly, with no float drift', () => {
    expect(
      svc.priceVariant({ price: '0.1' }).price.plus('0.2').toString(),
    ).toBe('0.3');
  });
  it('shows compare-at only when it is higher', () => {
    expect(
      svc.priceVariant({ price: '500', compareAtPrice: '650' }),
    ).toMatchObject({ onSale: true });
    expect(
      svc.priceVariant({ price: '500', compareAtPrice: '500' }),
    ).toMatchObject({ onSale: false, compareAtPrice: null });
    expect(
      svc.priceVariant({ price: '500', compareAtPrice: '400' }).compareAtPrice,
    ).toBeNull();
  });
  it('rounds once, to paisa', () => {
    expect(svc.priceVariant({ price: '10.005' }).price.toString()).toBe(
      '10.01',
    );
  });
});
