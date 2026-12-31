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

/** M-72 (D-104): products several customers bought together. */
describe('often bought together (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const run = hex(4);
  const v: Record<string, string> = {};

  const make = async (name: string) => {
    const slug = `bt-${name}-${run}`;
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
        translations: {
          create: [{ locale: 'en', name: `Together ${name} ${run}` }],
        },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 200,
            stockQuantity: 200,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    v[name] = p.variants[0].id;
  };

  const buy = async (phone: string, names: string[]) => {
    const res = await api()
      .post(`${API}/admin/orders`)
      .set(bearer(owner))
      .set('Idempotency-Key', hex(12))
      .send({
        customerName: 'Shopper',
        customerPhone: phone,
        address: {
          recipientName: 'Shopper',
          phone,
          thanaId,
          line1: `House ${hex(2)}`,
        },
        paymentMethod: 'COD',
        channel: 'PHONE',
        lines: names.map((n) => ({ variantId: v[n], quantity: 1 })),
      })
      .expect(201);
    return res.body.data.id as string;
  };
  const together = async (name: string) =>
    (
      await api().get(`${API}/products/bt-${name}-${run}/together`).expect(200)
    ).body.data.map((c: { slug: string }) => c.slug.split('-')[1]);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    for (const n of ['a', 'b', 'c', 'd']) await make(n);

    // A with B: three different customers.
    for (let i = 0; i < 3; i++) await buy(freshPhone(), ['a', 'b']);
    // A with C: two customers, and a third whose order was cancelled.
    for (let i = 0; i < 2; i++) await buy(freshPhone(), ['a', 'c']);
    const cancelled = await buy(freshPhone(), ['a', 'c']);
    await prisma.order.update({
      where: { id: cancelled },
      data: { status: 'CANCELLED' },
    });
    // A with D: one customer, many times.
    const repeat = freshPhone();
    for (let i = 0; i < 3; i++) await buy(repeat, ['a', 'd']);
  });
  afterAll(() => ctx.app.close());

  it('suggests only what several customers bought together', async () => {
    expect(await together('a')).toEqual(['b']);
    expect(await together('b')).toEqual(['a']);
    expect(await together('c')).toEqual([]);
    expect(await together('d')).toEqual([]);
  });

  it('is public and 404s for an unknown product', async () => {
    await api().get(`${API}/products/no-such-${run}/together`).expect(404);
  });
});
