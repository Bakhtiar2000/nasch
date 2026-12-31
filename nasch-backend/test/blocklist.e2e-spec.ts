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

describe('blocklist (e2e, D-92)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let variantId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const id = () => randomBytes(16).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  /** A guest cash order; `visitorId` ties it to a browser. */
  const send = async (o: {
    phone: string;
    line1: string;
    visitorId?: string;
  }) => {
    const cart = hex(32); // a guest basket token: 64 hex characters
    await api()
      .post(`${API}/cart/items`)
      .set('x-cart-token', cart)
      .send({ variantId, quantity: 1 })
      .expect(201);
    return api()
      .post(`${API}/orders`)
      .set('x-cart-token', cart)
      .set('Idempotency-Key', hex(12))
      .send({
        customerName: 'Mahmud Hasan',
        customerPhone: o.phone,
        address: {
          recipientName: 'Mahmud',
          phone: o.phone,
          thanaId,
          line1: o.line1,
        },
        paymentMethod: 'COD',
        ...(o.visitorId
          ? { attribution: { visitorId: o.visitorId, sessionId: id() } }
          : {}),
      });
  };
  /** `send`, awaitable as is or with `.expect(status)`. */
  const place = (o: Parameters<typeof send>[0]) => {
    const p = send(o);
    return Object.assign(p, {
      expect: async (status: number) => {
        const r = await p;
        expect(r.status).toBe(status);
        return r;
      },
    });
  };
  const stock = async () =>
    (
      await prisma.productVariant.findUniqueOrThrow({
        where: { id: variantId },
      })
    ).stockQuantity;

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const slug = `block-${hex(5)}`;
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

  afterAll(async () => {
    await ctx.app.close();
  });

  it("blocks an order's phone, address and browser from cash orders, without saying which", async () => {
    const phone = freshPhone();
    const browser = id();
    const street = `House ${hex(3)}, Road 5, Mirpur`;
    const first = data(
      await place({ phone, line1: street, visitorId: browser }).expect(201),
    );
    const blocked = data(
      await api()
        .post(`${API}/admin/orders/${first.id}/block`)
        .set(bearer(owner))
        .send({
          kinds: ['PHONE', 'ADDRESS', 'DEVICE'],
          reason: 'Refused 3 parcels',
        })
        .expect(201),
    );
    expect(blocked.map((b: { kind: string }) => b.kind).sort()).toEqual([
      'ADDRESS',
      'DEVICE',
      'PHONE',
    ]);
    // A browser's key is never shown, only which order it placed.
    const device = blocked.find((b: { kind: string }) => b.kind === 'DEVICE');
    expect(device.label).toBe(`The browser that placed ${first.orderNumber}`);
    expect(device).not.toHaveProperty('key');

    const before = await stock();
    const byPhone = await place({ phone, line1: 'Flat 2A, House 9, Banani' });
    expect(byPhone.status).toBe(403);
    expect(byPhone.body.message).toBe(
      'We cannot take a cash-on-delivery order with these details. Please call us to place it.',
    );
    // The same street typed differently.
    await place({
      phone: freshPhone(),
      line1: `  ${street.toUpperCase().replace(/,/g, ' ')} `,
    }).expect(403);
    await place({
      phone: freshPhone(),
      line1: 'Flat 2A, House 9, Banani',
      visitorId: browser,
    }).expect(403);
    expect(await stock()).toBe(before); // refused before any stock was claimed

    await place({
      phone: freshPhone(),
      line1: 'Flat 2A, House 9, Banani',
    }).expect(201);

    const detail = data(
      await api()
        .get(`${API}/admin/orders/${first.id}`)
        .set(bearer(owner))
        .expect(200),
    );
    expect(detail.blocked).toHaveLength(3);

    // Unblocking the phone lets it order again (other details clean).
    const phoneEntry = blocked.find(
      (b: { kind: string }) => b.kind === 'PHONE',
    );
    await api()
      .delete(`${API}/admin/blocklist/${phoneEntry.id}`)
      .set(bearer(owner))
      .expect(200);
    await api()
      .delete(`${API}/admin/blocklist/${phoneEntry.id}`)
      .set(bearer(owner))
      .expect(404);
    await place({ phone, line1: 'Flat 2A, House 9, Banani' }).expect(201);
  });

  it('blocks a reported phone once, and is for order staff only', async () => {
    const phone = freshPhone();
    const entry = data(
      await api()
        .post(`${API}/admin/blocklist`)
        .set(bearer(owner))
        .send({ phone: `+88 ${phone}`, reason: 'Prank caller' })
        .expect(201),
    );
    expect(entry).toMatchObject({ kind: 'PHONE', label: phone });
    const again = data(
      await api()
        .post(`${API}/admin/blocklist`)
        .set(bearer(owner))
        .send({ phone, reason: 'Reported twice' })
        .expect(201),
    );
    expect(again.id).toBe(entry.id);
    await place({ phone, line1: 'House 4, Road 8, Uttara' }).expect(403);

    const list = await api()
      .get(`${API}/admin/blocklist`)
      .query({ searchTerm: phone })
      .set(bearer(owner))
      .expect(200);
    expect(list.body.meta.totalCount).toBe(1);

    await api()
      .post(`${API}/admin/blocklist`)
      .set(bearer(owner))
      .send({ phone, reason: 'x' })
      .expect(400);
    const noBrowser = data(
      await place({
        phone: freshPhone(),
        line1: 'House 4, Road 8, Uttara',
      }).expect(201),
    );
    await api()
      .post(`${API}/admin/orders/${noBrowser.id}/block`)
      .set(bearer(owner))
      .send({ kinds: ['DEVICE'], reason: 'No browser here' })
      .expect(422);

    const customer = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Not Staff',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    await api().get(`${API}/admin/blocklist`).set(bearer(customer)).expect(403);
  });
});
