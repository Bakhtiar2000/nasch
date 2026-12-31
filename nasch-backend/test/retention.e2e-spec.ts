import { randomBytes } from 'node:crypto';
import { AnalyticsRetentionScheduler } from '../src/main/analytics/analytics-retention.scheduler';
import { NotificationRetentionScheduler } from '../src/main/notification/notification-retention.scheduler';
import { PrismaService } from '../src/prisma/prisma.service';
import { createE2eApp, type E2eContext } from './e2e-app';

describe('retention sweeps (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
  });
  afterAll(() => ctx.app.close());

  it('folds raw analytics older than 13 months into daily totals', async () => {
    const campaign = `e2e-retention-${randomBytes(4).toString('hex')}`;
    const v1 = randomBytes(8).toString('hex');
    const v2 = randomBytes(8).toString('hex');
    // 2023-01-14 20:00 UTC is 15 January in Dhaka; 2023-01-15 17:59 UTC too.
    const early = new Date('2023-01-14T20:00:00Z');
    const late = new Date('2023-01-15T17:59:00Z');
    const kept = new Date('2023-02-01T00:00:00Z');
    const base = { source: 'facebook', medium: 'social', campaign };
    await prisma.analyticsEvent.createMany({
      data: [
        {
          ...base,
          name: 'page_view',
          visitorKey: v1,
          sessionKey: 's1',
          occurredAt: early,
        },
        {
          ...base,
          name: 'page_view',
          visitorKey: v1,
          sessionKey: 's1',
          occurredAt: late,
        },
        {
          ...base,
          name: 'page_view',
          visitorKey: v2,
          sessionKey: 's2',
          occurredAt: late,
        },
        {
          ...base,
          name: 'add_to_cart',
          visitorKey: v2,
          sessionKey: 's2',
          occurredAt: late,
        },
        {
          ...base,
          name: 'page_view',
          visitorKey: v1,
          sessionKey: 's3',
          occurredAt: kept,
        },
      ],
    });

    try {
      // Thirteen months before 20 Feb 2024 is 20 Jan 2023: 15 January goes,
      // 1 February stays.
      const sweep = ctx.app.get(AnalyticsRetentionScheduler);
      expect(
        await sweep.tick(new Date('2024-02-20T06:00:00Z')),
      ).toBeGreaterThanOrEqual(4);

      const raw = await prisma.analyticsEvent.findMany({ where: { campaign } });
      expect(raw.map((e) => e.occurredAt.toISOString())).toEqual([
        kept.toISOString(),
      ]);

      const daily = await prisma.analyticsDaily.findMany({
        where: { campaign },
        orderBy: { name: 'asc' },
      });
      expect(
        daily.map((d) => ({
          day: d.day.toISOString().slice(0, 10),
          name: d.name,
          source: d.source,
          events: d.events,
          visitors: d.visitors,
          sessions: d.sessions,
        })),
      ).toEqual([
        {
          day: '2023-01-15',
          name: 'page_view',
          source: 'facebook',
          events: 3,
          visitors: 2,
          sessions: 2,
        },
        {
          day: '2023-01-15',
          name: 'add_to_cart',
          source: 'facebook',
          events: 1,
          visitors: 1,
          sessions: 1,
        },
      ]);

      // A second run has nothing left to fold for that window.
      expect(await sweep.tick(new Date('2024-02-20T06:00:00Z'))).toBe(0);
    } finally {
      await prisma.analyticsEvent.deleteMany({ where: { campaign } });
      await prisma.analyticsDaily.deleteMany({ where: { campaign } });
    }
  });

  it('deletes page-speed samples after 90 days (D-86)', async () => {
    const now = new Date('2031-06-01T00:00:00Z');
    const at = (days: number) => new Date(now.getTime() - days * 86_400_000);
    const old = await prisma.webVital.create({
      data: {
        metric: 'LCP',
        value: 1,
        rating: 'GOOD',
        route: '/',
        device: 'MOBILE',
        createdAt: at(91),
      },
    });
    const kept = await prisma.webVital.create({
      data: {
        metric: 'LCP',
        value: 1,
        rating: 'GOOD',
        route: '/',
        device: 'MOBILE',
        createdAt: at(89),
      },
    });
    try {
      await ctx.app.get(AnalyticsRetentionScheduler).tick(now);
      expect(
        await prisma.webVital.findUnique({ where: { id: old.id } }),
      ).toBeNull();
      expect(
        await prisma.webVital.findUnique({ where: { id: kept.id } }),
      ).not.toBeNull();
    } finally {
      await prisma.webVital.deleteMany({
        where: { id: { in: [old.id, kept.id] } },
      });
    }
  });

  it('deletes sent and failed messages after 90 days, never pending ones', async () => {
    const tag = randomBytes(6).toString('hex');
    const now = new Date();
    const old = new Date(now.getTime() - 100 * 24 * 60 * 60_000);
    const recent = new Date(now.getTime() - 10 * 24 * 60 * 60_000);
    const row = (
      status: 'SENT' | 'FAILED' | 'PENDING',
      createdAt: Date,
      n: string,
    ) => ({
      dedupeKey: `e2e-retention:${tag}:${n}`,
      channel: 'EMAIL' as const,
      recipient: 'retention@e2e.nasch.local',
      template: 'order-confirmed',
      data: {},
      status,
      createdAt,
      nextAttemptAt: status === 'PENDING' ? now : createdAt,
    });
    await prisma.notification.createMany({
      data: [
        row('SENT', old, 'old-sent'),
        row('FAILED', old, 'old-failed'),
        row('PENDING', old, 'old-pending'),
        row('SENT', recent, 'recent-sent'),
      ],
    });
    try {
      await ctx.app.get(NotificationRetentionScheduler).tick(now);
      const left = await prisma.notification.findMany({
        where: { dedupeKey: { startsWith: `e2e-retention:${tag}:` } },
        orderBy: { dedupeKey: 'asc' },
      });
      expect(left.map((n) => n.dedupeKey.split(':')[2])).toEqual([
        'old-pending',
        'recent-sent',
      ]);
    } finally {
      await prisma.notification.deleteMany({
        where: { dedupeKey: { startsWith: `e2e-retention:${tag}:` } },
      });
    }
  });
});
