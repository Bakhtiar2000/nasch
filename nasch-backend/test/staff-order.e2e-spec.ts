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

/** M-66 (D-97): orders staff take by phone or chat. */
describe('console order entry (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let variantId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const e164 = (p: string) => `+880${p.slice(1)}`;

  const body = (phone: string, extra: object = {}) => ({
    customerName: 'Rokeya Begum',
    customerPhone: phone,
    address: {
      recipientName: 'Rokeya',
      phone,
      thanaId,
      line1: 'House 3, Road 8',
    },
    paymentMethod: 'COD',
    channel: 'PHONE',
    lines: [
      { variantId, quantity: 2 },
      { variantId, quantity: 1 },
    ],
    ...extra,
  });
  const enter = (b: object, key = hex(12), auth = owner) =>
    api()
      .post(`${API}/admin/orders`)
      .set(bearer(auth))
      .set('Idempotency-Key', key)
      .send(b);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const slug = `staff-${hex(5)}`;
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
            price: 250,
            stockQuantity: 10,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    variantId = p.variants[0].id;
  });
  afterAll(() => ctx.app.close());

  it('places the listed items like a checkout, with the channel as source', async () => {
    const phone = freshPhone();
    const key = hex(12);
    const res = await enter(body(phone), key).expect(201);
    const { id, orderNumber } = data(res);
    expect(orderNumber).toMatch(/^NSC-/);
    const o = await prisma.order.findUniqueOrThrow({
      where: { id },
      include: { items: true, events: true },
    });
    expect(o.customerPhone).toBe(e164(phone));
    expect(o.items).toHaveLength(1); // repeated item added together
    expect(o.items[0].quantity).toBe(3);
    expect(o.subtotal.toString()).toBe('750'); // priced by the server
    expect(o.trafficSource).toBe('phone');
    expect(o.trafficMedium).toBe('staff');
    expect(o.events[0]).toMatchObject({ actorType: 'STAFF' });
    expect(o.holdReason).toBeNull();
    expect(
      (
        await prisma.productVariant.findUniqueOrThrow({
          where: { id: variantId },
        })
      ).stockQuantity,
    ).toBe(7);
    // A retry with the same key returns the same order.
    const again = await enter(body(phone), key).expect(200);
    expect(data(again).id).toBe(id);
    // No funnel "purchase" for a console order.
    expect(
      await prisma.analyticsEvent.count({
        where: { name: 'purchase', orderId: id },
      }),
    ).toBe(0);
  });

  it('takes an order from a blocked phone (the way D-92 leaves open)', async () => {
    const phone = freshPhone();
    await api()
      .post(`${API}/admin/blocklist`)
      .set(bearer(owner))
      .send({ phone, reason: 'Refused two parcels' })
      .expect(201);
    await enter(body(phone, { lines: [{ variantId, quantity: 1 }] })).expect(
      201,
    );
  });

  it('refuses what it cannot sell, and non-staff', async () => {
    const phone = freshPhone();
    await enter(body(phone, { lines: [{ variantId, quantity: 50 }] })).expect(
      409,
    );
    await enter(
      body(phone, {
        lines: [
          { variantId: '7d1f6c64-0d0b-4d55-9a53-3d9f5f3f0a11', quantity: 1 },
        ],
      }),
    ).expect(400);
    await enter(body(phone, { lines: [] })).expect(400);
    await enter(body(phone, { channel: 'CARRIER_PIGEON' })).expect(400);
    await enter(
      body(phone, { addressId: '7d1f6c64-0d0b-4d55-9a53-3d9f5f3f0a11' }),
    ).expect(400);
    const reg = await api()
      .post(`${API}/auth/register`)
      .send({
        fullName: 'Not Staff',
        phone: freshPhone(),
        password: 'Sweet-Treats-9',
      })
      .expect(201);
    await enter(body(phone), hex(12), data(reg).accessToken).expect(403);
    await api()
      .post(`${API}/admin/orders`)
      .set(bearer(owner))
      .send(body(phone))
      .expect(400); // no Idempotency-Key
  });
});
