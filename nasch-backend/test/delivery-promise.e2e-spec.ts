import { randomBytes } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { DeliveryPromiseService } from '../src/main/delivery-promise/delivery-promise.service';
import {
  API,
  bearer,
  createE2eApp,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('delivery promise on product pages (e2e, D-101)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let promises: DeliveryPromiseService;
  let owner: string;
  const api = () => ctx.http();
  const hex = (n = 5) => randomBytes(n).toString('hex');

  // 10 March 2031 in Dhaka: 10:00 (before the 16:00 cut-off) and 17:00.
  const morning = new Date('2031-03-10T04:00:00Z');
  const evening = new Date('2031-03-10T11:00:00Z');

  const settings = (values: Record<string, number>) =>
    api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({ values })
      .expect(200);

  const makeProduct = async (
    stockQuantity: number | null,
    leadTimeHours = 0,
  ) => {
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const slug = `fixture-${hex()}`;
    const p = await prisma.product.create({
      data: {
        slug,
        categoryId: cat.id,
        productTypeId: type.id,
        status: 'ACTIVE',
        publishedAt: new Date(),
        leadTimeHours,
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 300,
            stockQuantity,
            isDefault: true,
          },
        },
      },
    });
    return { slug, id: p.id };
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    promises = ctx.app.get(DeliveryPromiseService);
    owner = await ownerToken(ctx);
    await settings({ 'delivery.cutoffHour': 16 });
  });
  afterAll(async () => {
    await settings({
      'delivery.insideDhakaDays': 0,
      'delivery.outsideDhakaDays': 0,
    });
    await ctx.app.close();
  });

  it('is public, never cached, and 404s for a product that is not live', async () => {
    const p = await makeProduct(5);
    const res = await api()
      .get(`${API}/products/${p.slug}/delivery`)
      .expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data.kind).toBe('IN_STOCK');
    await api().get(`${API}/products/no-such-${hex()}/delivery`).expect(404);
    await api()
      .get(`${API}/products/${p.slug}/delivery?variantId=not-a-uuid`)
      .expect(400);
  });

  it('gives a made-to-order product its earliest day, from the checkout rules', async () => {
    const p = await makeProduct(null, 48);
    // Before the cut-off: two days' lead time from today.
    expect(await promises.forProduct(p.slug, undefined, morning)).toEqual({
      kind: 'MADE_TO_ORDER',
      earliest: '2031-03-12',
      orderBy: '2031-03-10T10:00:00.000Z',
    });
    expect((await promises.forProduct(p.slug, undefined, evening)).kind).toBe(
      'MADE_TO_ORDER',
    );
    expect(await promises.forProduct(p.slug, undefined, evening)).toMatchObject(
      {
        earliest: '2031-03-13',
        orderBy: null,
      },
    );

    // The 12th is full: the earliest day moves, and the cut-off no longer matters.
    const rule = await prisma.productionCapacityRule.create({
      data: {
        name: `Fixture ${p.slug}`,
        scope: 'PRODUCT',
        productId: p.id,
        dailyMax: 1,
      },
    });
    await prisma.productionCapacityUse.create({
      data: {
        ruleId: rule.id,
        date: new Date('2031-03-12T00:00:00Z'),
        used: 1,
      },
    });
    expect(await promises.forProduct(p.slug, undefined, morning)).toEqual({
      kind: 'MADE_TO_ORDER',
      earliest: '2031-03-13',
      orderBy: null,
    });
    await prisma.productionCapacityRule.delete({ where: { id: rule.id } });
  });

  it('dispatches in-stock items today before the cut-off and estimates arrival only when set', async () => {
    const p = await makeProduct(5);
    expect(await promises.forProduct(p.slug, undefined, morning)).toEqual({
      kind: 'IN_STOCK',
      dispatch: '2031-03-10',
      insideDhaka: null,
      outsideDhaka: null,
      orderBy: '2031-03-10T10:00:00.000Z',
    });
    await settings({
      'delivery.insideDhakaDays': 1,
      'delivery.outsideDhakaDays': 3,
    });
    expect(await promises.forProduct(p.slug, undefined, evening)).toEqual({
      kind: 'IN_STOCK',
      dispatch: '2031-03-11',
      insideDhaka: '2031-03-12',
      outsideDhaka: '2031-03-14',
      orderBy: null,
    });

    // A closed day is skipped for dispatch.
    const closed = await prisma.blackoutDate.create({
      data: { date: new Date('2031-03-11T00:00:00Z'), reason: 'Fixture' },
    });
    expect(await promises.forProduct(p.slug, undefined, evening)).toMatchObject(
      {
        dispatch: '2031-03-12',
        insideDhaka: '2031-03-13',
      },
    );
    await prisma.blackoutDate.delete({ where: { id: closed.id } });

    const gone = await makeProduct(0);
    expect(await promises.forProduct(gone.slug, undefined, morning)).toEqual({
      kind: 'UNAVAILABLE',
    });
  });
});
