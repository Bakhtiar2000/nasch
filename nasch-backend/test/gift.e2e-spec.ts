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

/** M-67 (D-99): gift orders. */
describe('gift orders (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let variantId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  const place = async (gift: unknown) => {
    const cart = hex(32);
    const sender = freshPhone();
    const recipient = freshPhone();
    await api()
      .post(`${API}/cart/items`)
      .set('x-cart-token', cart)
      .send({ variantId, quantity: 1 })
      .expect(201);
    const res = await api()
      .post(`${API}/orders`)
      .set('x-cart-token', cart)
      .set('Idempotency-Key', hex(12))
      .send({
        customerName: 'Ayesha Rahman',
        customerPhone: sender,
        address: {
          recipientName: 'Nusrat Jahan',
          phone: recipient,
          thanaId,
          line1: 'House 2, Road 14',
        },
        paymentMethod: 'COD',
        ...(gift === undefined ? {} : { gift }),
      });
    return { res, sender, recipient };
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const slug = `gift-${hex(5)}`;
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
            stockQuantity: 50,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    variantId = p.variants[0].id;
  });
  afterAll(() => ctx.app.close());

  it('keeps the card message and sender, delivers to the recipient, texts the customer', async () => {
    const { res, sender, recipient } = await place({
      message: '  Happy birthday!\r\n\r\n\r\n\r\nLove\u0007 always  ',
      from: 'Ayesha',
    });
    expect(res.status).toBe(201);
    const o = data(res);
    expect(o).toMatchObject({
      isGift: true,
      giftMessage: 'Happy birthday!\n\nLove always', // tidied, control chars gone
      giftFrom: 'Ayesha',
    });
    expect(o.shippingAddress.phone).toBe(`+880${recipient.slice(1)}`);
    const detail = data(
      await api()
        .get(`${API}/admin/orders/${o.id}`)
        .set(bearer(owner))
        .expect(200),
    );
    expect(detail.isGift).toBe(true);
    // The order messages go to the customer, never the recipient.
    const outbox = await prisma.notification.findMany({
      where: { dedupeKey: { startsWith: `order:${o.id}:` } },
    });
    expect(outbox.length).toBeGreaterThan(0);
    for (const n of outbox)
      expect(n.recipient).not.toBe(`+880${recipient.slice(1)}`);
    expect(sender).not.toBe(recipient);
  });

  it('is not a gift without one, and refuses a long card', async () => {
    const plain = await place(undefined);
    expect(plain.res.status).toBe(201);
    expect(data(plain.res).isGift).toBe(false);
    const empty = await place({});
    expect(data(empty.res)).toMatchObject({ isGift: true, giftMessage: null });
    expect((await place({ message: 'x'.repeat(301) })).res.status).toBe(400);
  });
});
