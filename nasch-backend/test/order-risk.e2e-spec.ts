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

describe('order risk score (e2e, D-91)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let variantId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  const register = async () => {
    const res = await api()
      .post(`${API}/auth/register`)
      .send({
        fullName: 'Risk Tester',
        phone: freshPhone(),
        password: 'Sweet-Treats-9',
      })
      .expect(201);
    return data(res).accessToken as string;
  };

  /** A signed-in cash-on-delivery order, delivered to `phone`. */
  const place = async (
    token: string,
    o: { phone: string; name?: string; line1?: string; quantity?: number },
  ) => {
    await api()
      .post(`${API}/cart/items`)
      .set(bearer(token))
      .send({ variantId, quantity: o.quantity ?? 1 })
      .expect(201);
    return data(
      await api()
        .post(`${API}/orders`)
        .set(bearer(token))
        .set('Idempotency-Key', hex(12))
        .send({
          customerName: o.name ?? 'Nusrat Jahan',
          customerPhone: o.phone,
          address: {
            recipientName: o.name ?? 'Nusrat Jahan',
            phone: o.phone,
            thanaId,
            line1: o.line1 ?? 'Flat 4C, House 18, Road 7, Dhanmondi',
          },
          paymentMethod: 'COD',
        })
        .expect(201),
    );
  };

  const adminOrder = async (id: string) =>
    data(
      await api()
        .get(`${API}/admin/orders/${id}`)
        .set(bearer(owner))
        .expect(200),
    );

  const setting = (values: Record<string, unknown>) =>
    api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({ values })
      .expect(200);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    // Its own product, so ten of one item is always in stock.
    const slug = `risk-${hex(5)}`;
    const product = await prisma.product.create({
      data: {
        slug,
        categoryId: (
          await prisma.category.findFirstOrThrow({
            where: { slug: 'chocolates' },
          })
        ).id,
        productTypeId: (
          await prisma.productType.findFirstOrThrow({
            where: { name: 'Chocolate' },
          })
        ).id,
        status: 'ACTIVE',
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 300,
            stockQuantity: 500,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    variantId = product.variants[0].id;
    await setting({ 'order.riskHoldScore': null, 'order.riskHighValue': null });
  });

  afterAll(async () => {
    await setting({ 'order.riskHoldScore': null });
    await ctx.app.close();
  });

  it('scores an ordinary order low and never shows the score to the customer', async () => {
    const token = await register();
    const o = await place(token, { phone: freshPhone() });
    expect(o).not.toHaveProperty('riskScore');
    expect(o).not.toHaveProperty('riskReasons');
    const seen = await adminOrder(o.id);
    expect(seen.riskScore).toBe(0);
    expect(seen.riskReasons).toEqual([]);
    expect(seen.heldAt).toBeNull();

    const mine = data(
      await api().get(`${API}/orders`).set(bearer(token)).expect(200),
    );
    expect(mine[0]).not.toHaveProperty('riskScore');
    expect(mine[0]).not.toHaveProperty('holdReason');
    expect(mine[0]).not.toHaveProperty('visitorKey');
  });

  it('holds a cash order from a phone staff rejected before, with a made-up name', async () => {
    const phone = freshPhone();
    const first = await place(await register(), { phone });
    await api()
      .patch(`${API}/admin/orders/${first.id}/status`)
      .set(bearer(owner))
      .send({ status: 'REJECTED', note: 'Prank order' })
      .expect(200);

    const second = await place(await register(), {
      phone,
      name: 'xx',
      line1: 'abc',
    });
    const seen = await adminOrder(second.id);
    // Rejected before (30), made-up name (15), incomplete address (15).
    expect(seen.riskScore).toBe(60);
    expect(seen.riskReasons[0]).toEqual({
      points: 30,
      text: '1 earlier order from this phone rejected by staff',
    });
    expect(seen.holdReason).toMatch(/^Risk check: score 60\. /);
    expect(seen.heldAt).not.toBeNull();
    const events = await prisma.orderEvent.findMany({
      where: { orderId: second.id, type: 'HOLD_PLACED' },
    });
    expect(events).toHaveLength(1);
    expect(events[0].actorType).toBe('SYSTEM');

    // The console finds it with the risk filter; a wrong level is refused.
    const high = await api()
      .get(`${API}/admin/orders`)
      .query({ risk: 'HIGH', searchTerm: phone.slice(-8) })
      .set(bearer(owner))
      .expect(200);
    expect(high.body.data.map((r: { id: string }) => r.id)).toEqual([
      second.id,
    ]);
    await api()
      .get(`${API}/admin/orders`)
      .query({ risk: 'SEVERE' })
      .set(bearer(owner))
      .expect(400);
  });

  it('records the score without holding when the owner sets 0, and counts large first orders', async () => {
    await setting({ 'order.riskHoldScore': 0, 'order.riskHighValue': 500 });
    try {
      const o = await place(await register(), {
        phone: freshPhone(),
        name: '12',
        line1: 'abc',
        quantity: 10,
      });
      const seen = await adminOrder(o.id);
      // Large first order (20), 10 of one item (10), name (15), address (15).
      expect(seen.riskScore).toBe(60);
      expect(seen.heldAt).toBeNull();
    } finally {
      await setting({ 'order.riskHighValue': null });
    }
  });
});
