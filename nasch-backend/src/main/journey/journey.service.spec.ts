import type { AnalyticsService } from '../analytics/analytics.service';
import { NO_FACTS } from './journey-rules';
import type { JourneyRepository } from './journey.repository';
import { JourneyService } from './journey.service';

const NOW = new Date('2027-01-02T06:00:00Z'); // noon in Dhaka

function setup(over: Partial<Record<keyof JourneyRepository, unknown>> = {}) {
  const repo = {
    guestOrderId: jest.fn().mockResolvedValue(null),
    firstNameOf: jest.fn().mockResolvedValue({ fullName: 'Ayesha Rahman' }),
    ordersWentAhead: jest.fn().mockResolvedValue(0),
    activeOrder: jest.fn().mockResolvedValue(null),
    deliveredSince: jest.fn().mockResolvedValue(null),
    reviewedProducts: jest.fn().mockResolvedValue(new Set()),
    occasions: jest.fn().mockResolvedValue([]),
  };
  for (const [k, v] of Object.entries(over))
    (repo as Record<string, jest.Mock>)[k].mockResolvedValue(v);
  const analytics = {
    visitorKeyOf: jest.fn((id: string) => (id ? `key:${id}` : null)),
  };
  const service = new JourneyService(
    repo as unknown as JourneyRepository,
    analytics as unknown as AnalyticsService,
  );
  return { service, repo };
}

const item = (productId: string, slug: string, status = 'ACTIVE') => ({
  productId,
  variant: { product: { slug, status } },
});

describe('JourneyService (D-117)', () => {
  describe('a signed-in account', () => {
    it('gives the first name, orders, the order on its way and a near occasion', async () => {
      const { service, repo } = setup({
        ordersWentAhead: 4,
        activeOrder: { orderNumber: 'N-1', status: 'SHIPPED', heldAt: null },
        occasions: [{ id: 'o1', label: 'Ammu', month: 1, day: 5 }],
      });
      await expect(service.forAccount('u1', NOW)).resolves.toEqual({
        name: 'Ayesha',
        orders: 4,
        active: { number: 'N-1', stage: 'onTheWay' },
        delivered: null,
        occasion: { key: 'o1:2027', label: 'Ammu', days: 3 },
      });
      expect(repo.ordersWentAhead).toHaveBeenCalledWith({ userId: 'u1' });
      // Delivered within the last 72 hours.
      expect(repo.deliveredSince.mock.calls[0][1]).toEqual(
        new Date('2026-12-30T06:00:00Z'),
      );
    });

    it('keeps quiet about a held order', async () => {
      const { service } = setup({
        activeOrder: { orderNumber: 'N-2', status: 'CONFIRMED', heldAt: NOW },
      });
      expect((await service.forAccount('u1', NOW)).active).toBeNull();
    });

    it('asks for a review of a shown product not yet reviewed', async () => {
      const { service, repo } = setup({
        deliveredSince: {
          orderNumber: 'N-3',
          items: [
            item('p0', 'gone', 'ARCHIVED'),
            item('p1', 'done'),
            item('p2', 'truffles'),
          ],
        },
        reviewedProducts: new Set(['p1']),
      });
      expect((await service.forAccount('u1', NOW)).delivered).toEqual({
        number: 'N-3',
        review: 'truffles',
      });
      expect(repo.reviewedProducts).toHaveBeenCalledWith('u1', ['p1', 'p2']);
    });

    it('has nothing to review when all are reviewed', async () => {
      const { service } = setup({
        deliveredSince: { orderNumber: 'N-4', items: [item('p1', 'done')] },
        reviewedProducts: new Set(['p1']),
      });
      expect(
        (await service.forAccount('u1', NOW)).delivered?.review,
      ).toBeNull();
    });
  });

  describe('a guest browser', () => {
    it('knows nothing without an order it placed', async () => {
      const { service, repo } = setup();
      await expect(service.forGuest('a'.repeat(32), NOW)).resolves.toEqual(
        NO_FACTS,
      );
      expect(repo.activeOrder).not.toHaveBeenCalled();
    });

    it('knows only its own order: no name, no occasions, no review', async () => {
      const { service, repo } = setup({
        guestOrderId: 'order-1',
        ordersWentAhead: 1,
        activeOrder: { orderNumber: 'N-5', status: 'PREPARING', heldAt: null },
        deliveredSince: { orderNumber: 'N-5', items: [item('p1', 'x')] },
      });
      await expect(service.forGuest('b'.repeat(32), NOW)).resolves.toEqual({
        name: null,
        orders: 1,
        active: { number: 'N-5', stage: 'preparing' },
        delivered: { number: 'N-5', review: null },
        occasion: null,
      });
      expect(repo.guestOrderId).toHaveBeenCalledWith(`key:${'b'.repeat(32)}`);
      expect(repo.activeOrder).toHaveBeenCalledWith({ id: 'order-1' });
      expect(repo.firstNameOf).not.toHaveBeenCalled();
      expect(repo.occasions).not.toHaveBeenCalled();
    });
  });
});
