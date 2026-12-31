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

/** M-71 (D-103): quotes for corporate and bulk leads. */
describe('corporate and bulk quotes (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let variantId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  const newLead = async () =>
    prisma.lead.create({
      data: {
        source: 'PHONE',
        topic: 'CORPORATE_GIFTING',
        name: 'Acme Ltd',
        company: 'Acme Ltd',
        phone: `+880${freshPhone().slice(1)}`,
        message: 'Year-end gifts for 50 staff',
      },
    });
  const quote = (leadId: string, body: object) =>
    api()
      .post(`${API}/admin/leads/${leadId}/quotes`)
      .set(bearer(owner))
      .send(body);
  const orderBody = (phone = freshPhone()) => ({
    customerName: 'Acme Ltd',
    customerPhone: phone,
    address: {
      recipientName: 'Front desk',
      phone,
      thanaId,
      line1: 'Level 4, Road 11',
    },
    paymentMethod: 'COD',
    channel: 'PHONE',
  });
  const order = (id: string, body: object = orderBody(), key = hex(12)) =>
    api()
      .post(`${API}/admin/quotes/${id}/order`)
      .set(bearer(owner))
      .set('Idempotency-Key', key)
      .send(body);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const slug = `quote-${hex(5)}`;
    const p = await prisma.product.create({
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
            stockQuantity: 100,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    variantId = p.variants[0].id;
  });
  afterAll(() => ctx.app.close());

  it('prices a bulk quote with the shop’s prices and one discount, and orders it once', async () => {
    const lead = await newLead();
    await quote(lead.id, { lines: [{ variantId, quantity: 200 }] }).expect(409); // stock is 100
    const q = data(
      await quote(lead.id, {
        lines: [{ variantId, quantity: 50 }],
        discountPercent: 10,
        validDays: 7,
        note: 'Gift-wrapped, company card in each box',
      }).expect(201),
    );
    expect(q).toMatchObject({
      status: 'OPEN',
      subtotal: '15000.00',
      discountTotal: '1500.00',
      total: '13500.00',
      discountPercent: 10,
    });
    expect(q.ref).toMatch(/^Q-\d+$/);
    expect(q.lines[0]).toMatchObject({ quantity: 50, unitPrice: '300.00' });
    const notes = await prisma.leadActivity.findMany({
      where: { leadId: lead.id },
    });
    expect(notes.some((n) => n.note?.includes(q.ref))).toBe(true);

    // Coupons do not stack on a quoted price: the field is not accepted.
    await order(q.id, { ...orderBody(), couponCode: 'ANY' }).expect(400);

    const key = hex(12);
    const body = orderBody();
    const placed = data(await order(q.id, body, key).expect(201));
    const o = await prisma.order.findUniqueOrThrow({
      where: { id: placed.id },
      include: { items: true },
    });
    // 50 in one line: console lines are not held to the shop's 20 (D-103).
    expect(o.items[0].quantity).toBe(50);
    expect(o.subtotal.toFixed(2)).toBe('15000.00');
    expect(o.discountTotal.toFixed(2)).toBe('1500.00');
    expect(o.couponCode).toBeNull();
    expect(
      (
        await prisma.productVariant.findUniqueOrThrow({
          where: { id: variantId },
        })
      ).stockQuantity,
    ).toBe(50);
    expect(
      await prisma.quote.findUniqueOrThrow({ where: { id: q.id } }),
    ).toMatchObject({
      status: 'ORDERED',
      orderId: placed.id,
    });
    expect(
      await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } }),
    ).toMatchObject({
      status: 'CONVERTED',
      orderId: placed.id,
    });

    // The same key gets the same order back; another order of it is refused.
    expect(data(await order(q.id, body, key).expect(200)).id).toBe(placed.id);
    await order(q.id).expect(409);
  });

  it('refuses an order once the price moved, after expiry, and after withdrawal', async () => {
    const lead = await newLead();
    const q = data(
      await quote(lead.id, { lines: [{ variantId, quantity: 5 }] }).expect(201),
    );

    await prisma.productVariant.update({
      where: { id: variantId },
      data: { price: 320 },
    });
    const moved = await order(q.id).expect(409);
    expect(moved.body.message).toMatch(/has changed since the quote/);
    await prisma.productVariant.update({
      where: { id: variantId },
      data: { price: 300 },
    });
    expect(
      (await prisma.quote.findUniqueOrThrow({ where: { id: q.id } })).status,
    ).toBe('OPEN');

    await prisma.quote.update({
      where: { id: q.id },
      data: { validUntil: new Date('2020-01-01T00:00:00Z') },
    });
    expect((await order(q.id).expect(409)).body.message).toMatch(/expired/);

    const q2 = data(
      await quote(lead.id, { lines: [{ variantId, quantity: 5 }] }).expect(201),
    );
    await api()
      .post(`${API}/admin/quotes/${q2.id}/withdraw`)
      .set(bearer(owner))
      .expect(200);
    await api()
      .post(`${API}/admin/quotes/${q2.id}/withdraw`)
      .set(bearer(owner))
      .expect(409);
    await order(q2.id).expect(409);

    const list = data(
      await api()
        .get(`${API}/admin/leads/${lead.id}/quotes`)
        .set(bearer(owner))
        .expect(200),
    );
    expect(list.map((x: { status: string }) => x.status).sort()).toEqual([
      'OPEN',
      'WITHDRAWN',
    ]);
  });

  it('needs the CRM right, and both rights to place', async () => {
    const lead = await newLead();
    await api()
      .post(`${API}/admin/leads/${lead.id}/quotes`)
      .send({})
      .expect(401);
    const customer = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Nadia Karim',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    await api()
      .post(`${API}/admin/leads/${lead.id}/quotes`)
      .set(bearer(customer))
      .send({ lines: [{ variantId, quantity: 1 }] })
      .expect(403);
  });
});
