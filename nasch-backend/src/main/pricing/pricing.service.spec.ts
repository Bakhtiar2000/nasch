import type { PricingRepository } from './pricing.repository';
import { PricingService } from './pricing.service';

const at = (iso: string) => new Date(iso);

function service(campaigns: unknown[] = []) {
  const repo = {
    liveCampaigns: jest.fn().mockResolvedValue(campaigns),
  } as unknown as PricingRepository;
  return new PricingService(repo);
}

describe('PricingService', () => {
  const svc = service();
  it('prices exactly, with no float drift', () => {
    expect(
      svc.priceVariant({ price: '0.1' }, 'p').price.plus('0.2').toString(),
    ).toBe('0.3');
  });
  it('shows compare-at only when it is higher', () => {
    expect(
      svc.priceVariant({ price: '500', compareAtPrice: '650' }, 'p'),
    ).toMatchObject({ onSale: true, campaign: null });
    expect(
      svc.priceVariant({ price: '500', compareAtPrice: '500' }, 'p'),
    ).toMatchObject({ onSale: false, compareAtPrice: null });
    expect(
      svc.priceVariant({ price: '500', compareAtPrice: '400' }, 'p')
        .compareAtPrice,
    ).toBeNull();
  });
  it('rounds once, to paisa', () => {
    expect(svc.priceVariant({ price: '10.005' }, 'p').price.toString()).toBe(
      '10.01',
    );
  });

  describe('with campaigns', () => {
    const eid = {
      id: 'c-eid',
      discountType: 'PERCENT',
      discountValue: '20',
      startsAt: at('2026-12-24T00:00:00Z'),
      endsAt: at('2026-12-31T00:00:00Z'),
      collection: { products: [{ productId: 'p1' }, { productId: 'p2' }] },
    };
    const flat = {
      id: 'c-flat',
      discountType: 'FIXED',
      discountValue: '150',
      startsAt: at('2026-12-20T00:00:00Z'),
      endsAt: at('2027-01-10T00:00:00Z'),
      collection: { products: [{ productId: 'p1' }] },
    };

    it('applies only inside the window, to covered products', async () => {
      const s = service([eid]);
      await s.refresh();
      const before = s.priceVariant(
        { price: 500 },
        'p1',
        at('2026-12-23T23:59:59Z'),
      );
      expect(before).toMatchObject({ onSale: false, campaign: null });
      const during = s.priceVariant(
        { price: 500 },
        'p1',
        at('2026-12-24T00:00:00Z'),
      );
      expect(during.price.toString()).toBe('400');
      expect(during.compareAtPrice?.toString()).toBe('500');
      expect(during.campaign).toEqual({ id: 'c-eid', endsAt: eid.endsAt });
      expect(
        s.priceVariant({ price: 500 }, 'p1', at('2026-12-31T00:00:00Z'))
          .campaign,
      ).toBeNull();
      expect(
        s.priceVariant({ price: 500 }, 'other', at('2026-12-25T00:00:00Z'))
          .campaign,
      ).toBeNull();
    });

    it('gives the customer the lowest price when campaigns overlap', async () => {
      const s = service([eid, flat]);
      await s.refresh();
      const now = at('2026-12-25T00:00:00Z');
      // 20% of 500 = 100 < 150 off → flat wins.
      expect(s.priceVariant({ price: 500 }, 'p1', now)).toMatchObject({
        campaign: { id: 'c-flat' },
      });
      // 20% of 1000 = 200 > 150 → percent wins.
      expect(s.priceVariant({ price: 1000 }, 'p1', now).price.toString()).toBe(
        '800',
      );
      // Flat 150 off a 120 item would make it free → only the percent applies.
      expect(s.priceVariant({ price: 120 }, 'p1', now).price.toString()).toBe(
        '96',
      );
    });

    it('keeps the higher struck-through price', async () => {
      const s = service([eid]);
      await s.refresh();
      const p = s.priceVariant(
        { price: 500, compareAtPrice: 650 },
        'p2',
        at('2026-12-25T00:00:00Z'),
      );
      expect(p.price.toString()).toBe('400');
      expect(p.compareAtPrice?.toString()).toBe('650');
    });

    it('keeps the last good set when a reload fails', async () => {
      const repo = {
        liveCampaigns: jest
          .fn()
          .mockResolvedValueOnce([eid])
          .mockRejectedValueOnce(new Error('db down')),
      } as unknown as PricingRepository;
      const s = new PricingService(repo);
      await s.refresh();
      await s.refresh();
      expect(
        s.priceVariant({ price: 500 }, 'p1', at('2026-12-25T00:00:00Z'))
          .campaign,
      ).not.toBeNull();
    });
  });
});
