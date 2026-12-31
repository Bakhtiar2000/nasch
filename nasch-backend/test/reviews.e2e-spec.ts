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

describe('reviews (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  const makeProduct = async (status: 'ACTIVE' | 'DRAFT' = 'ACTIVE') => {
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const slug = `fixture-${hex(5)}`;
    const p = await prisma.product.create({
      data: {
        slug,
        categoryId: cat.id,
        productTypeId: type.id,
        status,
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 300,
            stockQuantity: 20,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    return { slug, id: p.id, variantId: p.variants[0].id };
  };

  const register = async (fullName = 'Nadia Karim') => {
    const phone = freshPhone();
    const res = await api()
      .post(`${API}/auth/register`)
      .send({ fullName, phone, password: 'Sweet-Treats-9' })
      .expect(201);
    return { token: data(res).accessToken as string, phone };
  };

  const review = (slug: string, token: string, body: object) =>
    api().post(`${API}/products/${slug}/reviews`).set(bearer(token)).send(body);

  const moderate = (id: string, status: string, note?: string) =>
    api()
      .post(`${API}/admin/reviews/${id}/moderate`)
      .set(bearer(owner))
      .send({ status, ...(note ? { note } : {}) });

  const publicList = async (slug: string) =>
    data(
      // The storefront always sends ?lang (lib/catalogue/server.ts).
      await api()
        .get(`${API}/products/${slug}/reviews`)
        .query({ lang: 'en' })
        .expect(200),
    );

  /** A delivered order of the product for this customer. */
  const deliver = async (token: string, variantId: string) => {
    await api()
      .post(`${API}/cart/items`)
      .set(bearer(token))
      .send({ variantId, quantity: 1 })
      .expect(201);
    const orderPhone = freshPhone();
    const o = data(
      await api()
        .post(`${API}/orders`)
        .set(bearer(token))
        .set('Idempotency-Key', hex(12))
        .send({
          customerName: 'Rafiq Islam',
          customerPhone: orderPhone,
          address: {
            recipientName: 'Rafiq',
            phone: orderPhone,
            thanaId,
            line1: 'House 3, Road 9',
          },
          paymentMethod: 'COD',
        })
        .expect(201),
    );
    const to = (status: string) =>
      api()
        .patch(`${API}/admin/orders/${o.id}/status`)
        .set(bearer(owner))
        .send({ status })
        .expect(200);
    for (const s of ['CONFIRMED', 'PROCESSING', 'READY_TO_SHIP', 'SHIPPED'])
      await to(s);
    await api()
      .post(`${API}/admin/orders/${o.id}/cash`)
      .set(bearer(owner))
      .send({ reference: `SHEET-${o.orderNumber}` })
      .expect(200);
    await to('DELIVERED');
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('is moderated, verified only after delivery, and shown without personal details', async () => {
    const p = await makeProduct();
    const a = await register('Nadia Karim');
    const b = await register('Rafiq Islam');

    await review(p.slug, a.token, { rating: 4, body: 'short' }).expect(400);
    await review(p.slug, a.token, {
      rating: 6,
      body: 'Lovely truffles, rich.',
    }).expect(400);
    const ra = data(
      await review(p.slug, a.token, {
        rating: 4,
        title: 'Rich',
        body: 'Lovely truffles, rich and smooth.',
      }).expect(201),
    );
    expect(ra).toMatchObject({ status: 'PENDING', verified: false });
    await review(p.slug, a.token, {
      rating: 5,
      body: 'Trying a second time.',
    }).expect(409);
    // Nothing shows until it is approved.
    expect((await publicList(p.slug)).reviews).toEqual([]);

    await deliver(b.token, p.variantId);
    const rb = data(
      await review(p.slug, b.token, {
        rating: 2,
        body: 'Arrived a little melted this time.',
      }).expect(201),
    );
    expect(rb.verified).toBe(true);

    await moderate(ra.id, 'APPROVED').expect(200);
    await moderate(rb.id, 'APPROVED').expect(200);
    await moderate(rb.id, 'APPROVED').expect(409);
    const shown = await publicList(p.slug);
    expect(shown.summary).toEqual({
      average: '3.00',
      count: 2,
      distribution: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 },
    });
    expect(shown.reviews.map((r: any) => r.author).sort()).toEqual([
      'Nadia K.',
      'Rafiq I.',
    ]);
    const text = JSON.stringify(shown);
    expect(text).not.toContain('Karim');
    expect(text).not.toContain(a.phone);
    expect(text).not.toContain('userId');

    // Taking one down needs a reason, which only its author sees.
    await moderate(rb.id, 'REJECTED').expect(400);
    await moderate(
      rb.id,
      'REJECTED',
      'Please contact us about the delivery',
    ).expect(200);
    expect((await publicList(p.slug)).summary).toMatchObject({
      average: '4.00',
      count: 1,
    });
    const own = data(
      await api()
        .get(`${API}/products/${p.slug}/reviews/mine`)
        .set(bearer(b.token))
        .expect(200),
    );
    expect(own).toMatchObject({
      status: 'REJECTED',
      decisionNote: 'Please contact us about the delivery',
    });
    const detail = data(
      await api().get(`${API}/products/${p.slug}`).expect(200),
    );
    expect(detail.rating).toEqual({ average: '4.00', count: 1 });
  });

  it('keeps what the customer wrote exactly as written', async () => {
    const p = await makeProduct();
    const a = await register();
    const r = data(
      await review(p.slug, a.token, {
        rating: 5,
        body: 'Best brownies in Dhaka.',
      }).expect(201),
    );
    await expect(
      prisma.review.update({
        where: { id: r.id },
        data: { body: 'Edited by staff' },
      }),
    ).rejects.toThrow(/never edited/);
    await expect(
      prisma.review.update({ where: { id: r.id }, data: { rating: 1 } }),
    ).rejects.toThrow(/never edited/);
  });

  it('refuses unpublished products, anonymous writers and non-moderators', async () => {
    const draft = await makeProduct('DRAFT');
    const a = await register();
    await review(draft.slug, a.token, {
      rating: 5,
      body: 'Not yet on sale here.',
    }).expect(404);
    await api()
      .post(`${API}/products/${draft.slug}/reviews`)
      .send({ rating: 5, body: 'No session at all here.' })
      .expect(401);
    await api().get(`${API}/admin/reviews`).set(bearer(a.token)).expect(403);
    const list = await api()
      .get(`${API}/admin/reviews`)
      .query({ status: 'PENDING' })
      .set(bearer(owner))
      .expect(200);
    expect(list.body.meta.totalCount).toBeGreaterThan(0);
  });
});
