import { randomBytes } from 'crypto';
import { StockAlertService } from '../src/main/stock-alert/stock-alert.service';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('wishlist, recently viewed, back in stock (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let alerts: StockAlertService;
  let owner: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  const makeProduct = async (
    stock: number | null,
    status: 'ACTIVE' | 'DRAFT' = 'ACTIVE',
  ) => {
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const slug = `fixture-${randomBytes(5).toString('hex')}`;
    const p = await prisma.product.create({
      data: {
        slug,
        categoryId: cat.id,
        productTypeId: type.id,
        status,
        publishedAt: new Date(),
        translations: {
          create: [
            { locale: 'en', name: `Truffles ${slug}` },
            { locale: 'bn', name: `ট্রাফল ${slug}` },
          ],
        },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 450,
            stockQuantity: stock,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    return { id: p.id, slug, variantId: p.variants[0].id };
  };

  const register = async () => {
    const phone = freshPhone();
    const res = await api()
      .post(`${API}/auth/register`)
      .send({ fullName: 'Nadia Karim', phone, password: 'Sweet-Treats-9' })
      .expect(201);
    return data(res).accessToken as string;
  };

  const adjust = (variantId: string, expected: number, delta: number) =>
    api()
      .post(`${API}/admin/inventory/${variantId}/adjust`)
      .set(bearer(owner))
      .send({ expected, delta, reason: 'Fresh batch from the kitchen' })
      .expect(200);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    alerts = ctx.app.get(StockAlertService);
    owner = await ownerToken(ctx);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('keeps one saved entry per product, priced now, and only while it is on sale', async () => {
    const user = await register();
    const a = await makeProduct(5);
    const b = await makeProduct(5);
    const draft = await makeProduct(5, 'DRAFT');

    await api().put(`${API}/wishlist/${a.id}`).expect(401);
    await api().put(`${API}/wishlist/${a.id}`).set(bearer(user)).expect(200);
    await api().put(`${API}/wishlist/${a.id}`).set(bearer(user)).expect(200);
    const ids = data(
      await api().put(`${API}/wishlist/${b.id}`).set(bearer(user)).expect(200),
    );
    expect(ids).toEqual([b.id, a.id]);
    await api()
      .put(`${API}/wishlist/${draft.id}`)
      .set(bearer(user))
      .expect(404);
    await api().put(`${API}/wishlist/not-a-uuid`).set(bearer(user)).expect(400);

    // A price change shows at once: nothing is stored with the entry.
    await prisma.productVariant.update({
      where: { id: a.variantId },
      data: { price: 500 },
    });
    // Taken off sale: it drops out of the list but the entry stays.
    await prisma.product.update({
      where: { id: b.id },
      data: { status: 'DRAFT' },
    });
    const list = data(
      await api()
        .get(`${API}/wishlist`)
        .query({ lang: 'en' })
        .set(bearer(user))
        .expect(200),
    );
    expect(list.map((c: any) => [c.slug, c.price])).toEqual([
      [a.slug, '500.00'],
    ]);
    expect(JSON.stringify(list)).not.toContain('costPrice');

    expect(
      data(
        await api()
          .delete(`${API}/wishlist/${a.id}`)
          .set(bearer(user))
          .expect(200),
      ),
    ).toEqual([b.id]);
  });

  it('turns remembered slugs into current cards, in order, skipping what is not on sale', async () => {
    const a = await makeProduct(5);
    const b = await makeProduct(0);
    const draft = await makeProduct(5, 'DRAFT');
    const cards = data(
      await api()
        .get(`${API}/products/recent`)
        .query({
          slugs: `${b.slug},${draft.slug},NOT A SLUG,${a.slug},${b.slug}`,
          lang: 'en',
        })
        .expect(200),
    );
    expect(cards.map((c: any) => [c.slug, c.inStock])).toEqual([
      [b.slug, false],
      [a.slug, true],
    ]);
    await api().get(`${API}/products/recent`).expect(400);
  });

  it('tells the customer once when it is back, and again only if they ask again', async () => {
    const user = await register();
    const me = data(
      await api().get(`${API}/users/me`).set(bearer(user)).expect(200),
    );
    const out = await makeProduct(0);
    const stocked = await makeProduct(4);
    const madeToOrder = await makeProduct(null);

    await api()
      .put(`${API}/stock-alerts/${stocked.variantId}`)
      .set(bearer(user))
      .expect(409);
    await api()
      .put(`${API}/stock-alerts/${madeToOrder.variantId}`)
      .set(bearer(user))
      .expect(409);
    expect(
      data(
        await api()
          .put(`${API}/stock-alerts/${out.variantId}`)
          .set(bearer(user))
          .expect(200),
      ),
    ).toEqual([out.variantId]);

    const sent = () =>
      prisma.notification.findMany({
        where: { template: 'BACK_IN_STOCK', recipient: me.phone },
        orderBy: { createdAt: 'asc' },
      });

    // Still out: nothing goes.
    await alerts.releaseDue();
    expect(await sent()).toHaveLength(0);

    await adjust(out.variantId, 0, 6);
    await alerts.releaseDue();
    await alerts.releaseDue();
    const first = await sent();
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ channel: 'SMS' });
    expect((first[0].data as any).link).toContain(`/product/${out.slug}`);
    expect(
      data(
        await api().get(`${API}/stock-alerts`).set(bearer(user)).expect(200),
      ),
    ).toEqual([]);

    // Sold out again; asking again re-arms it, and it is sent once more.
    await adjust(out.variantId, 6, -6);
    await api()
      .put(`${API}/stock-alerts/${out.variantId}`)
      .set(bearer(user))
      .expect(200);
    await adjust(out.variantId, 0, 2);
    await alerts.releaseDue();
    expect(await sent()).toHaveLength(2);

    // Withdrawn requests are never sent.
    await adjust(out.variantId, 2, -2);
    await api()
      .put(`${API}/stock-alerts/${out.variantId}`)
      .set(bearer(user))
      .expect(200);
    await api()
      .delete(`${API}/stock-alerts/${out.variantId}`)
      .set(bearer(user))
      .expect(200);
    await adjust(out.variantId, 0, 3);
    await alerts.releaseDue();
    expect(await sent()).toHaveLength(2);
  });
});
