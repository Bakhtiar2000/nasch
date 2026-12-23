import { randomBytes } from 'crypto';
import type { OrderStatus } from '../src/generated/prisma';
import { addDays, dhakaDate } from '../src/common/dhaka-time';
import { rawKeptFrom } from '../src/main/analytics/analytics-retention';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('reports: money received, Dhaka days, funnel (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const campaign = `report-${randomBytes(4).toString('hex')}`;
  const range = { from: '2025-03-01', to: '2025-03-03', campaign };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);

    const thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const variant = await prisma.productVariant.findFirstOrThrow({
      include: { product: true },
    });
    const order = (
      placedAt: string,
      total: number,
      status: OrderStatus,
      units: number,
    ) =>
      prisma.order.create({
        data: {
          orderNumber: `RPT-${randomBytes(5).toString('hex').toUpperCase()}`,
          customerName: 'Report Fixture',
          customerPhone: '+8801700000000',
          status,
          paymentMethod: 'COD',
          subtotal: total,
          total,
          thanaId,
          shippingAddress: { line1: 'House 1' },
          idempotencyKey: randomBytes(12).toString('hex'),
          placedAt: new Date(placedAt),
          trafficSource: 'rsrc',
          trafficMedium: 'email',
          trafficCampaign: campaign,
          items: {
            create: {
              variantId: variant.id,
              productId: variant.productId,
              productName: 'Report Truffle',
              sku: variant.sku,
              unitPrice: total / units,
              quantity: units,
              lineTotal: total,
            },
          },
        },
      });

    // 20:00 UTC on 1 March is 02:00 on 2 March in Dhaka.
    const a = await order('2025-03-01T20:00:00Z', 1000, 'DELIVERED', 2);
    await order('2025-03-01T10:00:00Z', 500, 'CANCELLED', 1);
    await order('2025-03-03T03:00:00Z', 700, 'CONFIRMED', 1);
    await prisma.payment.create({
      data: {
        orderId: a.id,
        method: 'COD',
        status: 'PAID',
        amount: 1000,
        createdAt: new Date('2025-03-02T05:00:00Z'),
      },
    });
    await prisma.orderEvent.create({
      data: {
        orderId: a.id,
        type: 'STATUS_CHANGED',
        fromStatus: 'OUT_FOR_DELIVERY',
        toStatus: 'DELIVERED',
        actorType: 'STAFF',
        createdAt: new Date('2025-03-02T06:00:00Z'),
      },
    });
    await prisma.refund.create({
      data: {
        orderId: a.id,
        amount: 200,
        method: 'CASH',
        status: 'COMPLETED',
        completedAt: new Date('2025-03-03T04:00:00Z'),
      },
    });
    // A refund still pending is not money gone.
    await prisma.refund.create({
      data: { orderId: a.id, amount: 50, method: 'CASH', status: 'PENDING' },
    });

    const v1 = randomBytes(16).toString('hex');
    const v2 = randomBytes(16).toString('hex');
    // Visits are recent: raw events are kept 13 months (SECURITY.md), so the
    // March 2025 range above has no visitor figures, only order figures.
    const at = new Date(Date.now() - 24 * 60 * 60_000);
    await prisma.analyticsEvent.createMany({
      data: [
        {
          name: 'page_view',
          visitorKey: v1,
          occurredAt: at,
          campaign,
          source: 'rsrc',
        },
        {
          name: 'page_view',
          visitorKey: v1,
          occurredAt: at,
          campaign,
          source: 'rsrc',
        },
        {
          name: 'page_view',
          visitorKey: v2,
          occurredAt: at,
          campaign,
          source: 'rsrc',
        },
        {
          name: 'view_item',
          visitorKey: v1,
          occurredAt: at,
          campaign,
          source: 'rsrc',
        },
        {
          name: 'add_to_cart',
          visitorKey: v1,
          occurredAt: at,
          campaign,
          source: 'rsrc',
        },
        {
          name: 'begin_checkout',
          visitorKey: v1,
          occurredAt: at,
          campaign,
          source: 'rsrc',
        },
      ],
    });
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('keeps placed, paid and delivered apart, and revenue is money received', async () => {
    const r = data(
      await api()
        .get(`${API}/admin/reports/overview`)
        .query(range)
        .set(bearer(owner))
        .expect(200),
    );
    expect(r.range).toEqual({ from: '2025-03-01', to: '2025-03-03' });
    expect(r.totals).toEqual({
      ordersPlaced: 3,
      ordersCancelled: 1,
      orderValue: '1700.00',
      averageOrderValue: '850.00',
      moneyReceived: '800.00',
      paymentsReceived: '1000.00',
      refunds: '200.00',
      paidOrders: 1,
      delivered: 1,
      newCustomers: null, // not filterable by source
    });

    // Every Dhaka day is present; the 02:00 order is on the 2nd.
    expect(
      r.series.map((d: any) => [d.day, d.ordersPlaced, d.moneyReceived]),
    ).toEqual([
      ['2025-03-01', 1, '0.00'],
      ['2025-03-02', 1, '1000.00'],
      ['2025-03-03', 1, '-200.00'],
    ]);

    expect(r.funnel.map((s: any) => [s.key, s.count, s.ofPrevious])).toEqual([
      // March 2025 is past the 13-month raw window: no visitor figures, and
      // the report says so instead of showing zeros as if nobody came.
      ['visitors', 0, null],
      ['productViews', 0, null],
      ['addToCart', 0, null],
      ['checkoutStarted', 0, null],
      // Orders are not visitors: no step rate across the two.
      ['orderPlaced', 3, null],
      ['paymentCompleted', 1, 33.3],
      ['orderDelivered', 1, 100],
    ]);
    expect(r.visitorsCountedFrom).toBe(rawKeptFrom(new Date()));
    expect(r.conversionRate).toBeNull();
    expect(r.topProducts).toEqual([
      expect.objectContaining({
        name: 'Report Truffle',
        units: 3,
        orders: 2,
        value: '1700.00',
      }),
    ]);
    expect(r.sources).toEqual([
      {
        source: 'rsrc',
        medium: 'email',
        orders: 3,
        orderValue: '1700.00',
        // Net of the refund, so the column adds up to the headline figure.
        moneyReceived: '800.00',
      },
    ]);
    expect(r.sources[0].moneyReceived).toBe(r.totals.moneyReceived);
    expect(r.choices.campaigns).toContain(campaign);
    expect(r.definitions.moneyReceived).toMatch(/less refunds/);
  });

  it('counts distinct visitors per funnel step inside the raw window', async () => {
    const today = dhakaDate(new Date());
    const r = data(
      await api()
        .get(`${API}/admin/reports/overview`)
        .query({ from: addDays(today, -3), to: today, campaign })
        .set(bearer(owner))
        .expect(200),
    );
    expect(r.visitorsCountedFrom).toBeNull();
    expect(
      r.funnel.slice(0, 4).map((s: any) => [s.key, s.count, s.ofPrevious]),
    ).toEqual([
      ['visitors', 2, null],
      ['productViews', 1, 50],
      ['addToCart', 1, 100],
      ['checkoutStarted', 1, 100],
    ]);
  });

  it('exports CSV and refuses bad ranges and people without the right', async () => {
    const csv = await api()
      .get(`${API}/admin/reports/sales.csv`)
      .query(range)
      .set(bearer(owner))
      .expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    const lines = csv.text.trim().split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[2]).toBe('2025-03-02,1,0,1000.00,1000.00,0.00,1000.00,1,1');

    const products = await api()
      .get(`${API}/admin/reports/products.csv`)
      .query(range)
      .set(bearer(owner))
      .expect(200);
    expect(products.text).toContain('Report Truffle,3,2,1700.00');
    await api()
      .get(`${API}/admin/reports/sources.csv`)
      .query(range)
      .set(bearer(owner))
      .expect(200);

    await api()
      .get(`${API}/admin/reports/bogus.csv`)
      .set(bearer(owner))
      .expect(400);
    await api()
      .get(`${API}/admin/reports/overview`)
      .query({ from: '2025-03-05', to: '2025-03-01' })
      .set(bearer(owner))
      .expect(400);
    await api()
      .get(`${API}/admin/reports/overview`)
      .query({ from: '2023-01-01', to: '2025-03-01' })
      .set(bearer(owner))
      .expect(400);

    const t = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Curious',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    await api().get(`${API}/admin/reports/overview`).set(bearer(t)).expect(403);
    await api().get(`${API}/admin/reports/sales.csv`).expect(401);
  });
});
