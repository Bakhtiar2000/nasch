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
const HOUR = 3_600_000;

/**
 * D-114: visitors linked to the customers they are, the visitor list and its
 * interest levels, product interest, scroll/time events, guest baskets.
 * Every figure is isolated by a campaign or a person unique to this run.
 */
describe('visitors and product interest (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const hex = (n: number) => randomBytes(n).toString('hex');
  const campaign = `d113-${hex(3)}`;
  const touch = { source: 'facebook', medium: 'cpc', campaign };

  const send = (visitorId: string, events: object[], status = 202) =>
    api()
      .post(`${API}/events`)
      .set('User-Agent', BROWSER)
      .send({ visitorId, sessionId: hex(16), touch, events })
      .expect(status);

  const keyOf = async (visitorId: string) => {
    // The stored key is a keyed hash; find it through an event we just sent.
    const marker = `marker-${hex(4)}`;
    await send(visitorId, [{ name: 'search', searchTerm: marker }]);
    return (
      await prisma.analyticsEvent.findFirstOrThrow({
        where: { searchTerm: marker },
      })
    ).visitorKey!;
  };

  const makeProduct = async (name: string) => {
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const slug = `d113-${hex(5)}`;
    return prisma.product.create({
      data: {
        slug,
        categoryId: cat.id,
        productTypeId: type.id,
        status: 'ACTIVE',
        fulfilmentMode: 'STOCKED',
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 450,
            stockQuantity: 100,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
  };

  const register = async (fullName: string) => {
    const t = data(
      await api()
        .post(`${API}/auth/register`)
        .send({ fullName, phone: freshPhone(), password: 'Sweet-Treats-9' })
        .expect(201),
    ).accessToken as string;
    const me = data(await api().get(`${API}/users/me`).set(bearer(t)));
    return { t, id: me.id as string, phone: me.phone as string };
  };

  const guestOrder = async (
    visitorId: string,
    variantId: string,
    name: string,
  ) => {
    const tok = hex(32);
    const phone = freshPhone();
    await api()
      .post(`${API}/cart/items`)
      .set('x-cart-token', tok)
      .send({ variantId, quantity: 1 })
      .expect(201);
    return data(
      await api()
        .post(`${API}/orders`)
        .set('x-cart-token', tok)
        .set('Idempotency-Key', hex(12))
        .send({
          customerName: name,
          customerPhone: phone,
          address: { recipientName: name, phone, thanaId, line1: 'House 3' },
          paymentMethod: 'COD',
          attribution: { visitorId, sessionId: hex(16), last: touch },
        })
        .expect(201),
    ) as { orderNumber: string };
  };

  const visitors = (query: object = {}, status = 200) =>
    api()
      .get(`${API}/admin/reports/visitors`)
      .query(query)
      .set(bearer(owner))
      .expect(status);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('stores scroll depth and time on screen, within bounds', async () => {
    const v = hex(16);
    const p = await makeProduct('Scroll fixture');
    await send(v, [
      {
        name: 'scroll',
        path: `/product/${p.slug}`,
        productId: p.id,
        scrollPercent: 75,
      },
      {
        name: 'user_engagement',
        path: `/product/${p.slug}`,
        productId: p.id,
        engagedSeconds: 48,
      },
    ]);
    const rows = await prisma.analyticsEvent.findMany({
      where: { productId: p.id },
      orderBy: { name: 'asc' },
    });
    expect(
      rows.map((r) => [r.name, r.scrollPercent, r.engagedSeconds]),
    ).toEqual([
      ['scroll', 75, null],
      ['user_engagement', null, 48],
    ]);
    await send(v, [{ name: 'scroll', scrollPercent: 30 }], 400);
    await send(v, [{ name: 'user_engagement', engagedSeconds: 5000 }], 400);
    await send(v, [{ name: 'user_engagement', engagedSeconds: 0 }], 400);
  });

  it('links a signed-in customer’s browser, never staff, never without sign-in', async () => {
    const v = hex(16);
    await api()
      .post(`${API}/events/identify`)
      .send({ visitorId: v })
      .expect(401);
    const c = await register('Linked Customer');
    expect(
      data(
        await api()
          .post(`${API}/events/identify`)
          .set(bearer(c.t))
          .send({ visitorId: v })
          .expect(200),
      ),
    ).toEqual({ linked: true });
    const key = await keyOf(v);
    const link = await prisma.analyticsVisitor.findUniqueOrThrow({
      where: { visitorKey: key },
    });
    expect(link).toMatchObject({ userId: c.id, orderId: null, via: 'SIGN_IN' });
    // The raw browser id is never stored.
    expect(
      await prisma.analyticsVisitor.count({ where: { visitorKey: v } }),
    ).toBe(0);

    const staffBrowser = hex(16);
    expect(
      data(
        await api()
          .post(`${API}/events/identify`)
          .set(bearer(owner))
          .send({ visitorId: staffBrowser })
          .expect(200),
      ),
    ).toEqual({ linked: false });
    await api()
      .post(`${API}/events/identify`)
      .set(bearer(c.t))
      .send({ visitorId: 'not-hex' })
      .expect(400);
  });

  it('lists people by interest: named customers, guests by their order, unknown browsers', async () => {
    const [p1, p2, p3] = await Promise.all([
      makeProduct('Interest One'),
      makeProduct('Interest Two'),
      makeProduct('Interest Three'),
    ]);

    // A customer on two browsers who put something in the basket: hot, one row.
    const c = await register(`Hot Customer ${hex(2)}`);
    const phoneBrowser = hex(16);
    const laptop = hex(16);
    for (const v of [phoneBrowser, laptop])
      await api()
        .post(`${API}/events/identify`)
        .set(bearer(c.t))
        .send({ visitorId: v })
        .expect(200);
    await send(phoneBrowser, [
      { name: 'page_view', path: '/' },
      { name: 'view_item', productId: p1.id },
      { name: 'view_item', productId: p2.id },
    ]);
    await send(laptop, [
      { name: 'view_item', productId: p1.id },
      { name: 'add_to_cart', productId: p1.id, quantity: 1 },
      { name: 'user_engagement', engagedSeconds: 30 },
    ]);
    // Seen 40 days ago on the laptop: returning.
    await prisma.analyticsEvent.create({
      data: {
        name: 'page_view',
        visitorKey: await keyOf(laptop),
        occurredAt: new Date(Date.now() - 40 * 24 * HOUR),
        path: '/',
      },
    });

    // A guest who ordered: known by the order, level ORDERED.
    const guestBrowser = hex(16);
    const guestName = `Guest Buyer ${hex(2)}`;
    await send(guestBrowser, [{ name: 'view_item', productId: p1.id }]);
    const order = await guestOrder(guestBrowser, p1.variants[0].id, guestName);
    const guestLink = await prisma.analyticsVisitor.findUniqueOrThrow({
      where: { visitorKey: await keyOf(guestBrowser) },
      include: { order: true },
    });
    expect(guestLink).toMatchObject({ userId: null, via: 'ORDER' });
    expect(guestLink.order?.orderNumber).toBe(order.orderNumber);

    // Someone nobody knows, who looked at one product.
    const stranger = hex(16);
    await send(stranger, [{ name: 'view_item', productId: p3.id }]);

    const from = new Date(Date.now() - 7 * 24 * HOUR)
      .toISOString()
      .slice(0, 10);
    const found = data(await visitors({ from, q: c.phone }));
    expect(found.rows).toHaveLength(1);
    expect(found.rows[0]).toMatchObject({
      personId: `u_${c.id}`,
      who: { kind: 'customer', customerId: c.id, phone: c.phone },
      level: 'HOT',
      returning: true,
      browsers: 2,
      productsViewed: 2,
      basketAdds: 1,
      engagedSeconds: 30,
      orders: 0,
      source: 'facebook',
    });

    const guest = data(await visitors({ from, q: guestName })).rows;
    expect(guest).toHaveLength(1);
    expect(guest[0]).toMatchObject({
      who: { kind: 'guest', name: guestName, email: null },
      level: 'ORDERED',
      orders: 1,
    });
    expect(guest[0].personId).toMatch(/^o_/);

    // Who looked at product three: only the stranger, unnamed.
    const p3people = data(await visitors({ from, productId: p3.id })).rows;
    expect(p3people).toHaveLength(1);
    expect(p3people[0]).toMatchObject({ who: null, level: 'BROWSING' });
    expect(p3people[0].personId).toMatch(/^v_[0-9a-f]{32}$/);

    // Filters: level and "only people we can name".
    const hot = data(await visitors({ from, level: 'HOT', q: c.phone })).rows;
    expect(hot).toHaveLength(1);
    expect(
      data(await visitors({ from, level: 'WARM', q: c.phone })).rows,
    ).toHaveLength(0);
    const named = data(
      await visitors({ from, identified: 'yes', productId: p3.id }),
    ).rows;
    expect(named).toHaveLength(0);

    const all = data(await visitors({ from }));
    expect(all.summary.visitors).toBeGreaterThanOrEqual(3);
    expect(all.summary.identified).toBeGreaterThanOrEqual(2);
    expect(all.summary.hot).toBeGreaterThanOrEqual(1);
    expect(all.definitions.level).toMatch(/Hot/);

    // One person's page: their figures and what they did, newest first.
    const detail = data(
      await api()
        .get(`${API}/admin/reports/visitors/u_${c.id}`)
        .query({ from })
        .set(bearer(owner))
        .expect(200),
    );
    expect(detail.visitor.level).toBe('HOT');
    const names = (detail.timeline as any[]).map((e) => e.name);
    expect(names).toEqual(
      expect.arrayContaining(['add_to_cart', 'view_item', 'user_engagement']),
    );
    expect(
      (detail.timeline as any[]).find((e) => e.name === 'add_to_cart').product,
    ).toEqual({ id: p1.id, name: 'Interest One' });
    const times = (detail.timeline as any[]).map((e) => +new Date(e.at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);

    // The guest's page shows the order number on the purchase.
    const gd = data(
      await api()
        .get(`${API}/admin/reports/visitors/${guest[0].personId}`)
        .query({ from })
        .set(bearer(owner))
        .expect(200),
    );
    expect(
      (gd.timeline as any[]).find((e) => e.name === 'purchase').orderNumber,
    ).toBe(order.orderNumber);

    // A phone number is not an id; an unknown one is simply empty.
    await api()
      .get(`${API}/admin/reports/visitors/g_01711000000`)
      .set(bearer(owner))
      .expect(400);
    const unknown = data(
      await api()
        .get(`${API}/admin/reports/visitors/v_${hex(16)}`)
        .set(bearer(owner))
        .expect(200),
    );
    expect(unknown).toMatchObject({ visitor: null, timeline: [] });

    // Personal data: signed-in staff only, and a customer is refused.
    await api().get(`${API}/admin/reports/visitors`).expect(401);
    await api()
      .get(`${API}/admin/reports/visitors`)
      .set(bearer(c.t))
      .expect(403);
    await visitors({ level: 'LUKEWARM' }, 400);
  });

  it('counts interest per product in browsers, next to orders', async () => {
    const p = await makeProduct('Interest Product');
    const [a, b, c] = [hex(16), hex(16), hex(16)];
    await send(a, [
      { name: 'view_item', productId: p.id },
      { name: 'view_item', productId: p.id },
      { name: 'scroll', productId: p.id, scrollPercent: 90 },
      { name: 'user_engagement', productId: p.id, engagedSeconds: 60 },
    ]);
    await send(b, [
      { name: 'view_item', productId: p.id },
      { name: 'add_to_wishlist', productId: p.id },
      { name: 'add_to_cart', productId: p.id, quantity: 1 },
    ]);
    await send(c, [
      { name: 'view_item', productId: p.id },
      { name: 'add_to_cart', productId: p.id, quantity: 1 },
    ]);
    await guestOrder(c, p.variants[0].id, 'Interest Buyer');

    const rep = data(
      await api()
        .get(`${API}/admin/reports/interest`)
        .query({ campaign, sort: 'notBought' })
        .set(bearer(owner))
        .expect(200),
    );
    const row = (rep.rows as any[]).find((r) => r.productId === p.id);
    expect(row).toEqual({
      productId: p.id,
      name: 'Interest Product',
      slug: p.slug,
      views: 4,
      viewers: 3,
      wishlisted: 1,
      addedToBasket: 2,
      basketRate: 66.7,
      viewerBuyers: 1,
      notBought: 2,
      buyRate: 33.3,
      readMostRate: 33.3,
      averageSeconds: 15,
      orders: 1,
      units: 1,
    });
    expect(rep.sort).toBe('notBought');
    expect(rep.definitions.notBought).toBeTruthy();

    const csv = await api()
      .get(`${API}/admin/reports/interest.csv`)
      .query({ campaign })
      .set(bearer(owner))
      .expect(200);
    expect(csv.text).toContain('viewers_not_ordered');
    expect(csv.text).toContain('Interest Product');
    await api()
      .get(`${API}/admin/reports/interest`)
      .query({ sort: 'random' })
      .set(bearer(owner))
      .expect(400);
  });

  it('lists a guest’s idle basket, named when the browser is known', async () => {
    const p = await makeProduct('Basket fixture');
    const v = hex(16);
    const name = `Known Guest ${hex(2)}`;
    await guestOrder(v, p.variants[0].id, name);

    // The same browser comes back as a guest and leaves a basket.
    const tok = hex(32);
    await api()
      .post(`${API}/cart/items`)
      .set('x-cart-token', tok)
      .set('x-visitor-id', v)
      .send({ variantId: p.variants[0].id, quantity: 2 })
      .expect(201);
    const cart = await prisma.cart.findFirstOrThrow({
      where: { visitorKey: await keyOf(v), userId: null },
      orderBy: { createdAt: 'desc' },
    });
    await prisma.$executeRaw`UPDATE "carts" SET "updatedAt" = ${new Date(Date.now() - 5 * HOUR)} WHERE "id" = ${cart.id}`;

    let row: any;
    const first = await api()
      .get(`${API}/admin/abandoned-carts`)
      .set(bearer(owner))
      .expect(200);
    for (
      let page = 1;
      !row && page <= (first.body.meta?.totalPages as number);
      page++
    )
      row = (
        data(
          await api()
            .get(`${API}/admin/abandoned-carts`)
            .query({ pageNumber: page })
            .set(bearer(owner))
            .expect(200),
        ).rows as any[]
      ).find((r) => r.cartId === cart.id);
    expect(row).toMatchObject({
      guest: true,
      customer: null,
      guestContact: { name },
      items: 2,
      remindersSent: 0,
    });
  });
});
