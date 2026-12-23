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

describe('campaigns: timed prices through the pricing service (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const HOUR = 3_600_000;
  const iso = (msFromNow: number) =>
    new Date(Date.now() + msFromNow).toISOString();

  /** A published product with one variant at ৳500. */
  const product = async () => {
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const slug = `campaign-${randomBytes(5).toString('hex')}`;
    const p = await prisma.product.create({
      data: {
        slug,
        categoryId: cat.id,
        productTypeId: type.id,
        status: 'ACTIVE',
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 500,
            stockQuantity: 50,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    return { id: p.id, slug, variantId: p.variants[0].id };
  };

  const collection = async (productIds: string[], id?: string) =>
    data(
      await api()
        [id ? 'put' : 'post'](`${API}/admin/collections${id ? `/${id}` : ''}`)
        .set(bearer(owner))
        .send({
          kind: 'SEASONAL',
          isActive: true,
          translations: [
            { locale: 'en', name: `Eid ${randomBytes(3).toString('hex')}` },
          ],
          productIds,
        })
        .expect(id ? 200 : 201),
    ) as { id: string; slug: string };

  const priceOf = async (slug: string) => {
    const v = data(
      await api()
        .get(`${API}/products/${slug}`)
        .query({ lang: 'en' })
        .expect(200),
    ).variants[0];
    return v as {
      price: string;
      compareAtPrice: string | null;
      onSale: boolean;
      saleEndsAt: string | null;
    };
  };

  const campaign = (body: object, expect = 201) =>
    api()
      .post(`${API}/admin/campaigns`)
      .set(bearer(owner))
      .send({
        name: 'Eid sale',
        discountType: 'PERCENT',
        discountValue: 20,
        startsAt: iso(-60_000),
        endsAt: iso(24 * HOUR),
        ...body,
      })
      .expect(expect);

  const patch = (id: string, body: object, expect = 200) =>
    api()
      .patch(`${API}/admin/campaigns/${id}`)
      .set(bearer(owner))
      .send(body)
      .expect(expect);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('prices shown, basket and order from the campaign, on and off at once', async () => {
    const p = await product();
    const col = await collection([]);
    const c = data(await campaign({ collectionId: col.id }));
    expect(c.state).toBe('OFF');
    expect((await priceOf(p.slug)).price).toBe('500.00');

    // Switched on, but the product is not in the collection yet.
    expect(data(await patch(c.id, { isActive: true })).state).toBe('RUNNING');
    expect((await priceOf(p.slug)).price).toBe('500.00');

    // Membership decides: adding the product prices it at once.
    await collection([p.id], col.id);
    const shown = await priceOf(p.slug);
    expect(shown).toMatchObject({
      price: '400.00',
      compareAtPrice: '500.00',
      onSale: true,
    });
    expect(shown.saleEndsAt).toBeTruthy();

    const landing = data(
      await api()
        .get(`${API}/collections/${col.slug}`)
        .query({ lang: 'en' })
        .expect(200),
    );
    expect(landing.campaign).toMatchObject({
      discountType: 'PERCENT',
      discountValue: '20',
    });

    // The basket and the order charge what was shown, and remember why.
    const t = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Campaign Buyer',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    const phone = data(await api().get(`${API}/users/me`).set(bearer(t)))
      .phone as string;
    await api()
      .post(`${API}/cart/items`)
      .set(bearer(t))
      .send({ variantId: p.variantId, quantity: 2 })
      .expect(201);
    const cart = data(
      await api().get(`${API}/cart`).set(bearer(t)).expect(200),
    );
    expect(String(cart.lines[0].unitPrice)).toBe('400');
    const order = data(
      await api()
        .post(`${API}/orders`)
        .set(bearer(t))
        .set('Idempotency-Key', randomBytes(12).toString('hex'))
        .send({
          customerName: 'Campaign Buyer',
          customerPhone: phone,
          address: {
            recipientName: 'Buyer',
            phone,
            thanaId,
            line1: 'House 3, Road 9',
          },
          paymentMethod: 'COD',
        })
        .expect(201),
    );
    const line = await prisma.orderItem.findFirstOrThrow({
      where: {
        order: { orderNumber: order.orderNumber },
      },
    });
    expect(line.unitPrice.toString()).toBe('400');
    expect(line.campaignId).toBe(c.id);

    const listed = (
      data(
        await api()
          .get(`${API}/admin/campaigns`)
          .set(bearer(owner))
          .expect(200),
      ) as {
        id: string;
        sold: { units: number; orders: number };
      }[]
    ).find((x) => x.id === c.id);
    expect(listed?.sold).toEqual({ units: 2, orders: 1 });

    // Switched off: back to the normal price, and the landing page says nothing.
    await patch(c.id, { isActive: false });
    expect((await priceOf(p.slug)).price).toBe('500.00');
    expect(
      data(
        await api().get(`${API}/collections/${col.slug}`).query({ lang: 'en' }),
      ).campaign,
    ).toBeNull();

    // History keeps its campaign; the collection keeps its campaigns.
    await api()
      .delete(`${API}/admin/campaigns/${c.id}`)
      .set(bearer(owner))
      .expect(409);
    await api()
      .delete(`${API}/admin/collections/${col.id}`)
      .set(bearer(owner))
      .expect(409);
  });

  it('waits for the start and gives the lowest price when campaigns overlap', async () => {
    const p = await product();
    const col = await collection([p.id]);
    const later = data(
      await campaign({
        collectionId: col.id,
        isActive: true,
        startsAt: iso(HOUR),
        endsAt: iso(2 * HOUR),
      }),
    );
    expect(later.state).toBe('SCHEDULED');
    expect((await priceOf(p.slug)).price).toBe('500.00');

    const pct = data(
      await campaign({
        collectionId: col.id,
        isActive: true,
        discountValue: 10,
      }),
    );
    expect((await priceOf(p.slug)).price).toBe('450.00');
    const flat = data(
      await campaign({
        collectionId: col.id,
        isActive: true,
        discountType: 'FIXED',
        discountValue: 150,
      }),
    );
    expect((await priceOf(p.slug)).price).toBe('350.00');

    // Unused campaigns can go; then the next best applies.
    await api()
      .delete(`${API}/admin/campaigns/${flat.id}`)
      .set(bearer(owner))
      .expect(200);
    expect((await priceOf(p.slug)).price).toBe('450.00');
    for (const id of [pct.id, later.id])
      await api()
        .delete(`${API}/admin/campaigns/${id}`)
        .set(bearer(owner))
        .expect(200);
    await api()
      .delete(`${API}/admin/collections/${col.id}`)
      .set(bearer(owner))
      .expect(200);
    expect((await priceOf(p.slug)).price).toBe('500.00');
  });

  it('refuses bad terms, changes to history, and people without the right', async () => {
    const col = await collection([]);
    await campaign({ collectionId: col.id, discountValue: 95 }, 400);
    await campaign({ collectionId: col.id, discountValue: 12.5 }, 400);
    await campaign(
      { collectionId: col.id, endsAt: iso(-HOUR), startsAt: iso(-2 * HOUR) },
      400,
    );
    await campaign({ collectionId: col.id, endsAt: iso(100 * 24 * HOUR) }, 400);
    await campaign(
      { collectionId: '7d3c1a6e-0000-4000-8000-000000000000' },
      400,
    );
    await campaign({ collectionId: col.id, discountType: 'BOGUS' }, 400);

    const c = data(await campaign({ collectionId: col.id }));
    await prisma.campaign.update({
      where: { id: c.id },
      data: {
        startsAt: new Date(Date.now() - 2 * HOUR),
        endsAt: new Date(Date.now() - HOUR),
      },
    });
    await patch(c.id, { name: 'Renamed' }, 409);
    await api()
      .delete(`${API}/admin/campaigns/${c.id}`)
      .set(bearer(owner))
      .expect(200);

    const t = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Nosy',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    await api().get(`${API}/admin/campaigns`).set(bearer(t)).expect(403);
    await api().get(`${API}/admin/campaigns`).expect(401);
    await api()
      .delete(`${API}/admin/collections/${col.id}`)
      .set(bearer(owner))
      .expect(200);
  });
});
