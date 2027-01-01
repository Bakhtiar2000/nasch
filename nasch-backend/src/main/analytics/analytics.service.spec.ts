import { ConfigService } from '@nestjs/config';
import { UserRole, VisitorLinkSource } from 'src/generated/prisma';
import { money } from 'src/utils/money';
import type { AnalyticsRepository } from './analytics.repository';
import { AnalyticsService } from './analytics.service';

const BROWSER =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const VISITOR = 'a'.repeat(32);
const SESSION = 'b'.repeat(32);

function setup() {
  const repo = {
    insert: jest.fn().mockResolvedValue({ count: 1 }),
    linkVisitor: jest.fn().mockResolvedValue({}),
  };
  const config = new ConfigService({
    ACCESS_SECRET: 'test-access-secret-long-enough-for-hmac',
    FRONTEND_URL: 'https://nasch.example',
  });
  const service = new AnalyticsService(
    repo as unknown as AnalyticsRepository,
    config,
  );
  return { repo, service };
}

describe('AnalyticsService (D-114)', () => {
  it('keeps scroll depth and visible time, and drops them without a measure', async () => {
    const { repo, service } = setup();
    const r = await service.ingest(
      {
        visitorId: VISITOR,
        sessionId: SESSION,
        events: [
          { name: 'scroll', path: '/product/x', scrollPercent: 50 },
          { name: 'user_engagement', path: '/product/x', engagedSeconds: 42 },
          { name: 'scroll', path: '/product/x' },
          { name: 'user_engagement', path: '/product/x' },
          // A measure on an event that has none is not stored.
          { name: 'page_view', path: '/', scrollPercent: 90 },
        ],
      },
      BROWSER,
    );
    expect(r).toEqual({ accepted: 3 });
    const rows = repo.insert.mock.calls[0][0] as Record<string, unknown>[];
    expect(
      rows.map((x) => [x.name, x.scrollPercent, x.engagedSeconds]),
    ).toEqual([
      ['scroll', 50, null],
      ['user_engagement', null, 42],
      ['page_view', null, null],
    ]);
  });

  it('writes nothing when a batch holds only empty measures', async () => {
    const { repo, service } = setup();
    const r = await service.ingest(
      {
        visitorId: VISITOR,
        sessionId: SESSION,
        events: [{ name: 'scroll' }],
      },
      BROWSER,
    );
    expect(r).toEqual({ accepted: 0 });
    expect(repo.insert).not.toHaveBeenCalled();
  });

  it('links a signed-in customer to the hashed visitor, never the raw id', async () => {
    const { repo, service } = setup();
    const r = await service.identify(
      { id: 'user-1', role: UserRole.CUSTOMER },
      VISITOR,
    );
    expect(r).toEqual({ linked: true });
    const [key, owner, via] = repo.linkVisitor.mock.calls[0] as unknown[];
    expect(key).toBe(service.visitorKeyOf(VISITOR));
    expect(key).not.toBe(VISITOR);
    expect(owner).toEqual({ userId: 'user-1' });
    expect(via).toBe(VisitorLinkSource.SIGN_IN);
  });

  it('never links staff browsing the shop', async () => {
    const { repo, service } = setup();
    for (const role of [UserRole.STAFF, UserRole.OWNER]) {
      expect(await service.identify({ id: 'staff', role }, VISITOR)).toEqual({
        linked: false,
      });
    }
    expect(repo.linkVisitor).not.toHaveBeenCalled();
  });

  it('a purchase links the browser to the account, or to the guest order', async () => {
    const { repo, service } = setup();
    const visitorKey = service.visitorKeyOf(VISITOR);
    await service.record('purchase', {
      orderId: 'order-1',
      value: money('500'),
      visitorKey,
      userId: 'user-1',
    });
    await service.record('purchase', {
      orderId: 'order-2',
      value: money('500'),
      visitorKey,
      userId: null,
    });
    // Without a browser there is nothing to link.
    await service.record('purchase', { orderId: 'order-3', userId: 'u' });
    expect(repo.linkVisitor.mock.calls).toEqual([
      [visitorKey, { userId: 'user-1' }, VisitorLinkSource.ORDER],
      [visitorKey, { orderId: 'order-2' }, VisitorLinkSource.ORDER],
    ]);
  });

  it('a failed link never fails the order', async () => {
    const { repo, service } = setup();
    repo.linkVisitor.mockRejectedValueOnce(new Error('db down'));
    await expect(
      service.record('purchase', {
        orderId: 'order-1',
        visitorKey: service.visitorKeyOf(VISITOR),
      }),
    ).resolves.toBeUndefined();
  });
});
