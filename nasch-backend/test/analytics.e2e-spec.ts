import { randomBytes } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

const BROWSER =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

describe('first-party analytics and attribution (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let thanaId: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const id = () => randomBytes(16).toString('hex');

  const send = (body: object, ua = BROWSER, expect = 202) =>
    api().post(`${API}/events`).set('User-Agent', ua).send(body).expect(expect);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('real-visitor page speed (D-86)', () => {
    const vitals = (body: object, ua = BROWSER, status = 202) =>
      api()
        .post(`${API}/vitals`)
        .set('User-Agent', ua)
        .send(body)
        .expect(status);

    beforeAll(async () => {
      await prisma.webVital.deleteMany({});
    });

    it('stores anonymous samples, rated by the server, routes from a fixed list', async () => {
      const r = await vitals({
        samples: [
          {
            name: 'LCP',
            value: 2100,
            route: '/product/[slug]',
            device: 'MOBILE',
          },
          {
            name: 'LCP',
            value: 5200,
            route: '/product/[slug]',
            device: 'MOBILE',
          },
          { name: 'CLS', value: 0.02, route: '/', device: 'DESKTOP' },
          // An address instead of a pattern is not kept as one.
          {
            name: 'INP',
            value: 120,
            route: '/order/NA-1001',
            device: 'MOBILE',
          },
          // Impossible values are dropped.
          { name: 'LCP', value: -5, route: '/', device: 'MOBILE' },
        ],
      });
      expect(data(r)).toEqual({ accepted: 4 });
      const rows = await prisma.webVital.findMany({
        orderBy: { value: 'asc' },
      });
      expect(rows.map((v) => [v.metric, v.rating, v.route])).toEqual([
        ['CLS', 'GOOD', '/'],
        ['INP', 'GOOD', 'other'],
        ['LCP', 'GOOD', '/product/[slug]'],
        ['LCP', 'POOR', '/product/[slug]'],
      ]);
      // No identity of any kind on a sample.
      expect(Object.keys(rows[0]).sort()).toEqual(
        [
          'createdAt',
          'device',
          'id',
          'metric',
          'rating',
          'route',
          'value',
        ].sort(),
      );
    });

    it('ignores robots and refuses a browser-sent rating or an unknown measure', async () => {
      const r = await vitals(
        {
          samples: [{ name: 'LCP', value: 1000, route: '/', device: 'MOBILE' }],
        },
        'Googlebot/2.1 (+http://www.google.com/bot.html)',
      );
      expect(data(r)).toEqual({ accepted: 0 });
      await vitals(
        {
          samples: [
            {
              name: 'LCP',
              value: 1000,
              route: '/',
              device: 'MOBILE',
              rating: 'good',
            },
          ],
        },
        BROWSER,
        400,
      );
      await vitals(
        { samples: [{ name: 'FID', value: 10, route: '/', device: 'MOBILE' }] },
        BROWSER,
        400,
      );
    });

    it('reports the 75th percentile per measure and page kind, for staff only', async () => {
      await api().get(`${API}/admin/reports/web-vitals`).expect(401);
      const owner = await ownerToken(ctx);
      const rep = data(
        await api()
          .get(`${API}/admin/reports/web-vitals?days=7&device=MOBILE`)
          .set(bearer(owner))
          .expect(200),
      );
      expect(rep).toMatchObject({ days: 7, device: 'MOBILE', minSamples: 20 });
      // Two LCP samples on mobile: 2100 and 5200 → p75 = 4425, poor.
      expect(rep.overall.LCP).toEqual({
        samples: 2,
        p75: 4425,
        rating: 'POOR',
        good: 0.5,
        poor: 0.5,
      });
      expect(rep.overall.CLS).toBeUndefined(); // desktop only
      expect(rep.routes[0].route).toBe('/product/[slug]');
      expect(rep.routes[0].metrics.LCP.samples).toBe(2);
      await api()
        .get(`${API}/admin/reports/web-vitals?days=3`)
        .set(bearer(owner))
        .expect(400);
    });
  });

  it('stores browser events anonymously, and only behaviour', async () => {
    const visitorId = id();
    const sessionId = id();
    const campaign = `eid-${randomBytes(3).toString('hex')}`;
    const r = await send({
      visitorId,
      sessionId,
      touch: {
        source: 'Facebook',
        medium: 'cpc',
        campaign,
        landingPath: '/en/collection/eid?fbclid=abc',
      },
      events: [
        {
          name: 'page_view',
          path: '/en/product/truffle?phone=01712345678',
          locale: 'en',
        },
        {
          name: 'view_item',
          productId: '7d3c1a6e-0000-4000-8000-000000000001',
        },
        {
          name: 'add_to_cart',
          productId: '7d3c1a6e-0000-4000-8000-000000000001',
          quantity: 2,
        },
      ],
    });
    expect(data(r)).toEqual({ accepted: 3 });

    const rows = await prisma.analyticsEvent.findMany({ where: { campaign } });
    expect(rows).toHaveLength(3);
    for (const e of rows) {
      expect(e.source).toBe('facebook');
      expect(e.visitorKey).toMatch(/^[0-9a-f]{32}$/);
      expect(e.visitorKey).not.toBe(visitorId);
      expect(e.sessionKey).not.toBe(sessionId);
      expect(e.value).toBeNull();
    }
    // A query string can carry personal data: only the path is kept.
    expect(rows.find((e) => e.name === 'page_view')?.path).toBe(
      '/en/product/truffle',
    );

    // Crawlers are not visitors; money and leads are not the browser's to claim.
    expect(
      data(
        await send(
          { visitorId, sessionId, events: [{ name: 'page_view' }] },
          'Googlebot/2.1',
        ),
      ),
    ).toEqual({ accepted: 0 });
    await send(
      { visitorId, sessionId, events: [{ name: 'purchase' }] },
      BROWSER,
      400,
    );
    await send(
      { visitorId, sessionId, events: [{ name: 'refund' }] },
      BROWSER,
      400,
    );
    await send(
      { visitorId: 'not-hex', sessionId, events: [{ name: 'page_view' }] },
      BROWSER,
      400,
    );
    await send(
      {
        visitorId,
        sessionId,
        events: Array.from({ length: 21 }, () => ({ name: 'page_view' })),
      },
      BROWSER,
      400,
    );
    await send({ visitorId, sessionId, events: [] }, BROWSER, 400);

    // History is never rewritten.
    await expect(
      prisma.analyticsEvent.update({
        where: { id: rows[0].id },
        data: { path: '/x' },
      }),
    ).rejects.toThrow();
  });

  it('carries attribution onto the order and writes the purchase itself', async () => {
    const visitorId = id();
    const sessionId = id();
    const campaign = `winter-${randomBytes(3).toString('hex')}`;
    await send({
      visitorId,
      sessionId,
      touch: { source: 'newsletter', medium: 'email', campaign },
      events: [{ name: 'begin_checkout' }],
    });

    const variant = await prisma.productVariant.findFirstOrThrow({
      where: {
        stockQuantity: { gt: 5 },
        status: 'ACTIVE',
        product: { status: 'ACTIVE', fulfilmentMode: 'STOCKED' },
      },
    });
    const t = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Attributed Buyer',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    const phone = data(await api().get(`${API}/users/me`).set(bearer(t)))
      .phone as string;
    await api()
      .post(`${API}/cart/items`)
      .set(bearer(t))
      .send({ variantId: variant.id, quantity: 1 })
      .expect(201);
    const order = data(
      await api()
        .post(`${API}/orders`)
        .set(bearer(t))
        .set('Idempotency-Key', randomBytes(12).toString('hex'))
        .send({
          customerName: 'Attributed Buyer',
          customerPhone: phone,
          address: {
            recipientName: 'Buyer',
            phone,
            thanaId,
            line1: 'House 7, Road 2',
          },
          paymentMethod: 'COD',
          attribution: {
            visitorId,
            sessionId,
            first: {
              referrer: 'https://www.google.com/search?q=nasch+chocolate',
              landingPath: '/en',
              at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
            },
            last: { source: 'newsletter', medium: 'email', campaign },
          },
        })
        .expect(201),
    );

    const row = await prisma.order.findUniqueOrThrow({
      where: { orderNumber: order.orderNumber },
    });
    expect(row).toMatchObject({
      trafficSource: 'newsletter',
      trafficMedium: 'email',
      trafficCampaign: campaign,
    });
    const a = row.attribution as any;
    expect(a.first).toMatchObject({
      source: 'google',
      medium: 'organic',
      landingPath: '/en',
    });
    expect(a.last).toMatchObject({ source: 'newsletter', campaign });

    // The purchase event is the server's, with the real total, and joins the
    // same anonymous visitor as the browser's events.
    const purchase = await prisma.analyticsEvent.findFirstOrThrow({
      where: { name: 'purchase', orderId: row.id },
    });
    expect(purchase.value?.toString()).toBe(row.total.toString());
    expect(purchase.campaign).toBe(campaign);
    const browser = await prisma.analyticsEvent.findFirstOrThrow({
      where: { name: 'begin_checkout', campaign },
    });
    expect(purchase.visitorKey).toBe(browser.visitorKey);
    expect(row.visitorKey).toBe(browser.visitorKey);
  });

  it('counts a new website lead from the server side', async () => {
    const before = await prisma.analyticsEvent.count({
      where: { name: 'generate_lead' },
    });
    await api()
      .post(`${API}/inquiries`)
      .send({
        topic: 'CUSTOM_CAKE',
        name: 'Analytics Lead',
        phone: freshPhone(),
        message: 'A two-tier cake for 30 people, please.',
      })
      .expect(201);
    expect(
      await prisma.analyticsEvent.count({ where: { name: 'generate_lead' } }),
    ).toBe(before + 1);
  });
});
