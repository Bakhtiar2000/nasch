import { randomBytes } from 'crypto';
import type { OrderStatus } from '../src/generated/prisma';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

/** Delivery outcomes (M-62, D-95), on fixtures tagged with their own campaign. */
describe('delivery outcomes report (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const campaign = `deliv-${randomBytes(4).toString('hex')}`;
  const range = { from: '2025-04-01', to: '2025-04-07', campaign };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    const thanaId = (await prisma.thana.findFirstOrThrow()).id;

    /** An order placed at `placed`, with status events at the given times. */
    const order = async (o: {
      phone: string;
      placed: string;
      events: [OrderStatus, string][];
      status: OrderStatus;
      riskScore?: number;
      total?: number;
      failed?: 'APPROVED' | 'REJECTED';
    }) => {
      const total = o.total ?? 1000;
      const row = await prisma.order.create({
        data: {
          orderNumber: `DLV-${randomBytes(5).toString('hex').toUpperCase()}`,
          customerName: 'Delivery Fixture',
          customerPhone: o.phone,
          status: o.status,
          paymentMethod: 'COD',
          subtotal: total,
          total,
          thanaId,
          shippingAddress: { line1: 'House 1' },
          idempotencyKey: randomBytes(12).toString('hex'),
          placedAt: new Date(o.placed),
          riskScore: o.riskScore ?? null,
          trafficCampaign: campaign,
          events: {
            create: o.events.map(([toStatus, at]) => ({
              type: 'STATUS_CHANGED',
              toStatus,
              actorType: 'STAFF',
              createdAt: new Date(at),
            })),
          },
        },
      });
      if (o.failed)
        await prisma.returnRequest.create({
          data: {
            orderId: row.id,
            reason: 'DELIVERY_FAILED',
            status: o.failed,
            openedByStaff: true,
          },
        });
    };

    const regular = freshPhone().replace(/^0/, '+880');
    // Delivered, first order of this phone, low risk.
    await order({
      phone: regular,
      placed: '2025-04-01T04:00:00Z',
      status: 'DELIVERED',
      riskScore: 5,
      events: [
        ['SHIPPED', '2025-04-01T06:00:00Z'],
        ['DELIVERED', '2025-04-02T06:00:00Z'],
      ],
    });
    // Same phone again: refused at the door, high risk.
    await order({
      phone: regular,
      placed: '2025-04-03T04:00:00Z',
      status: 'RETURNED',
      riskScore: 60,
      total: 1250.5,
      failed: 'APPROVED',
      events: [
        ['SHIPPED', '2025-04-03T06:00:00Z'],
        ['OUT_FOR_DELIVERY', '2025-04-04T03:00:00Z'],
        ['RETURN_REQUESTED', '2025-04-04T09:00:00Z'],
      ],
    });
    // Handed over in the shop: ready → delivered, counts as left and delivered.
    await order({
      phone: freshPhone().replace(/^0/, '+880'),
      placed: '2025-04-05T04:00:00Z',
      status: 'DELIVERED',
      events: [['DELIVERED', '2025-04-05T05:00:00Z']],
    });
    // Still out.
    await order({
      phone: freshPhone().replace(/^0/, '+880'),
      placed: '2025-04-06T04:00:00Z',
      status: 'SHIPPED',
      riskScore: 30,
      events: [['SHIPPED', '2025-04-06T06:00:00Z']],
    });
    // A rejected failed-delivery claim is not a failure: still out.
    await order({
      phone: freshPhone().replace(/^0/, '+880'),
      placed: '2025-04-06T05:00:00Z',
      status: 'OUT_FOR_DELIVERY',
      riskScore: 30,
      failed: 'REJECTED',
      events: [['SHIPPED', '2025-04-06T07:00:00Z']],
    });
    // Left before the range (Dhaka 31 March 23:00): not counted.
    await order({
      phone: freshPhone().replace(/^0/, '+880'),
      placed: '2025-03-31T10:00:00Z',
      status: 'DELIVERED',
      events: [
        ['SHIPPED', '2025-03-31T17:00:00Z'],
        ['DELIVERED', '2025-04-01T08:00:00Z'],
      ],
    });
    // Never left (cancelled): not counted.
    await order({
      phone: freshPhone().replace(/^0/, '+880'),
      placed: '2025-04-02T04:00:00Z',
      status: 'CANCELLED',
      events: [['CANCELLED', '2025-04-02T05:00:00Z']],
    });
  });
  afterAll(() => ctx.app.close());

  it('counts what left in the period and how it ended', async () => {
    const r = data(
      await api()
        .get(`${API}/admin/reports/delivery`)
        .query(range)
        .set(bearer(owner))
        .expect(200),
    );
    expect(r.totals).toMatchObject({
      dispatched: 5,
      delivered: 2,
      failed: 1,
      open: 2,
      failureRate: 33.3,
    });
    expect(Number(r.totals.failedValue)).toBe(1250.5);
    const risk = Object.fromEntries(
      r.byRisk.map((g: any) => [g.key, [g.dispatched, g.failed]]),
    );
    expect(risk).toEqual({
      HIGH: [1, 1],
      MEDIUM: [2, 0],
      LOW: [1, 0],
      NONE: [1, 0],
    });
    const who = Object.fromEntries(
      r.byCustomer.map((g: any) => [g.key, [g.dispatched, g.failed]]),
    );
    expect(who).toEqual({ FIRST: [4, 0], REPEAT: [1, 1] });
    expect(r.byPayment).toHaveLength(1);
    expect(r.byDistrict[0]).toMatchObject({ dispatched: 5, failed: 1 });
    expect(r.definitions.failureRate).toMatch(/still out/i);
    expect(JSON.stringify(r)).not.toContain('+880'); // aggregates only
  });

  it('needs reports.view and a sane range', async () => {
    await api().get(`${API}/admin/reports/delivery`).expect(401);
    await api()
      .get(`${API}/admin/reports/delivery`)
      .query({ from: '2025-04-07', to: '2025-04-01' })
      .set(bearer(owner))
      .expect(400);
  });
});
