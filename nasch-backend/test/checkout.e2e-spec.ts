import { randomBytes } from 'crypto';
import { dhakaDate } from '../src/common/dhaka-time';
import { NotificationService } from '../src/main/notification/notification.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { trackingToken } from '../src/main/order/tracking-link';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  mailTo,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('cart and checkout (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  const run = Date.now().toString(36);
  const api = () => ctx.http();
  const key = () => randomBytes(12).toString('hex');
  const token = () => randomBytes(32).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  /** A fresh product with one variant. */
  const makeVariant = async (
    price: number,
    stock: number | null,
    over: { weight?: number; mode?: 'STOCKED' | 'MADE_TO_ORDER' } = {},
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
        status: 'ACTIVE',
        fulfilmentMode: over.mode ?? 'STOCKED',
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price,
            stockQuantity: stock,
            isDefault: true,
            weightGrams: over.weight ?? 0,
          },
        },
      },
      include: { variants: true },
    });
    return p.variants[0].id;
  };

  const addToCart = (variantId: string, quantity: number, tok: string) =>
    api()
      .post(`${API}/cart/items`)
      .set('x-cart-token', tok)
      .send({ variantId, quantity });

  // Each test orders from its own number: a fixed one collects refusals and
  // rejections across runs and gets held by the risk check (D-91).
  let phone = freshPhone();
  beforeEach(() => {
    phone = freshPhone();
  });

  const checkoutBody = (extra: object = {}) => ({
    customerName: 'Ayesha Rahman',
    customerPhone: phone,
    address: {
      recipientName: 'Ayesha',
      phone,
      thanaId,
      line1: 'House 12, Road 5',
      postalCode: '1212',
    },
    paymentMethod: 'COD',
    ...extra,
  });

  const place = (tok: string, body: object, k = key(), auth?: string) =>
    api()
      .post(`${API}/orders`)
      .set('x-cart-token', tok)
      .set('Idempotency-Key', k)
      .set(auth ? bearer(auth) : {})
      .send(body);

  const stockOf = async (id: string) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } }))
      .stockQuantity;

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    // One known default rate: ৳100, +৳50 per extra kg, free from ৳5000.
    const body = {
      scope: 'DEFAULT',
      fee: 100,
      extraPerKg: 50,
      freeOverSubtotal: 5000,
    };
    const existing = await prisma.shippingRate.findFirst({
      where: { scope: 'DEFAULT' },
    });
    if (existing)
      await api()
        .put(`${API}/admin/shipping-rates/${existing.id}`)
        .set(bearer(owner))
        .send(body)
        .expect(200);
    else
      await api()
        .post(`${API}/admin/shipping-rates`)
        .set(bearer(owner))
        .send(body)
        .expect(201);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('prices a guest basket and places a cash-on-delivery order', async () => {
    const v = await makeVariant(280.5, 10, { weight: 400 });
    const tok = token();
    await addToCart(v, 2, tok)
      .expect(201)
      .catch(() => undefined);
    const cart = data(
      await api().get(`${API}/cart`).set('x-cart-token', tok).expect(200),
    );
    expect(cart.lines).toHaveLength(1);
    expect(cart.subtotal).toBe('561');

    const quote = data(
      await api()
        .post(`${API}/checkout/quote`)
        .set('x-cart-token', tok)
        .send({ thanaId })
        .expect(200),
    );
    expect(quote.deliveryFee).toBe('100');
    expect(quote.total).toBe('661');

    const k = key();
    const res = await place(tok, checkoutBody(), k).expect(201);
    const order = data(res);
    expect(order.orderNumber).toMatch(/^NSC-\d+$/);
    expect(order.total).toBe('661');
    expect(order.status).toBe('PENDING');
    expect(order.paymentStatus).toBe('UNPAID');
    expect(order.items[0]).toMatchObject({
      quantity: 2,
      unitPrice: '280.5',
      lineTotal: '561',
    });
    expect(await stockOf(v)).toBe(8);

    const moves = await prisma.stockMovement.findMany({
      where: { orderId: order.id },
    });
    expect(moves).toEqual([
      expect.objectContaining({ type: 'SALE', quantity: -2, balanceAfter: 8 }),
    ]);

    // The basket is empty afterwards.
    const after = data(
      await api().get(`${API}/cart`).set('x-cart-token', tok).expect(200),
    );
    expect(after.lines).toHaveLength(0);

    // The same key again: the same order, no second sale.
    const again = await place(tok, checkoutBody(), k).expect(200);
    expect(data(again).id).toBe(order.id);
    expect(await stockOf(v)).toBe(8);

    // Found by number + phone, not by number alone.
    await api()
      .get(`${API}/orders/track`)
      .query({ number: order.orderNumber, phone })
      .expect(200);
    await api()
      .get(`${API}/orders/track`)
      .query({ number: order.orderNumber, phone: '01799999999' })
      .expect(404);
  });

  it('opens an order from its signed link, and from nothing else', async () => {
    const v = await makeVariant(150, 5);
    const tok = token();
    await addToCart(v, 1, tok);
    const o = data(await place(tok, checkoutBody()).expect(201));
    const byPhone = data(
      await api()
        .get(`${API}/orders/track`)
        .query({ number: o.orderNumber, phone })
        .expect(200),
    );
    const t = byPhone.trackingToken as string;
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    // Signed with the link key, never the session secret (R-23); the phone
    // is the stored, normalised one.
    expect(t).toBe(
      trackingToken(
        process.env.LINK_SECRET!,
        o.orderNumber,
        `+880${phone.slice(1)}`,
      ),
    );
    expect(t).not.toBe(
      trackingToken(
        process.env.ACCESS_SECRET!,
        o.orderNumber,
        `+880${phone.slice(1)}`,
      ),
    );
    const byLink = data(
      await api()
        .get(`${API}/orders/track`)
        .query({ number: o.orderNumber, t })
        .expect(200),
    );
    expect(byLink.id).toBe(o.id);
    // A token is bound to its order; a tweaked one, or none, finds nothing.
    const other = data(
      await place(
        await (async () => {
          const k = token();
          await addToCart(v, 1, k);
          return k;
        })(),
        checkoutBody(),
      ).expect(201),
    );
    await api()
      .get(`${API}/orders/track`)
      .query({ number: other.orderNumber, t })
      .expect(404);
    const flipped = (t[0] === 'A' ? 'B' : 'A') + t.slice(1);
    await api()
      .get(`${API}/orders/track`)
      .query({ number: o.orderNumber, t: flipped })
      .expect(404);
    await api()
      .get(`${API}/orders/track`)
      .query({ number: o.orderNumber, t: 'short' })
      .expect(400);
    await api()
      .get(`${API}/orders/track`)
      .query({ number: o.orderNumber })
      .expect(400);
  });

  it('needs an Idempotency-Key and refuses an empty basket', async () => {
    const tok = token();
    await api()
      .post(`${API}/orders`)
      .set('x-cart-token', tok)
      .send(checkoutBody())
      .expect(400);
    await place(tok, checkoutBody()).expect(400);
  });

  it('replays a key only to whoever placed the order', async () => {
    const v = await makeVariant(120, 5);
    const tok = token();
    await addToCart(v, 1, tok);
    const k = key();
    const o = data(await place(tok, checkoutBody(), k).expect(201));
    const placedBy = phone;

    // A stranger with the key (another guest, another number): no order back.
    phone = freshPhone();
    const stranger = await place(token(), checkoutBody(), k).expect(409);
    expect(JSON.stringify(stranger.body)).not.toContain(o.orderNumber);
    expect(JSON.stringify(stranger.body)).not.toContain('Ayesha');
    // A signed-in account replaying a guest's key, even with the right phone.
    phone = placedBy;
    await place(token(), checkoutBody(), k, owner).expect(409);
    // The guest who placed it gets it back.
    expect(data(await place(tok, checkoutBody(), k).expect(200)).id).toBe(o.id);
    expect(await stockOf(v)).toBe(4);
  });

  it('ignores a price sent by the browser', async () => {
    const v = await makeVariant(500, 5);
    const tok = token();
    await addToCart(v, 1, tok);
    await place(tok, checkoutBody({ total: 1, subtotal: 1 })).expect(400); // not an accepted field
    const ok = data(await place(tok, checkoutBody()).expect(201));
    expect(ok.subtotal).toBe('500');
  });

  it('adds weight-based delivery and free delivery above the threshold', async () => {
    const heavy = await makeVariant(900, 10, { weight: 2500 });
    const t1 = token();
    await addToCart(heavy, 1, t1);
    const q1 = data(
      await api()
        .post(`${API}/checkout/quote`)
        .set('x-cart-token', t1)
        .send({ thanaId })
        .expect(200),
    );
    expect(q1.deliveryFee).toBe('200'); // 100 + 2 extra kg × 50
    const rich = await makeVariant(2600, 10);
    const t2 = token();
    await addToCart(rich, 2, t2);
    const q2 = data(
      await api()
        .post(`${API}/checkout/quote`)
        .set('x-cart-token', t2)
        .send({ thanaId })
        .expect(200),
    );
    expect(q2.deliveryFee).toBe('0');
  });

  it('never oversells: 8 parallel buyers of 3 units → exactly 3 orders', async () => {
    const v = await makeVariant(150, 3);
    const buyers = Array.from({ length: 8 }, () => token());
    for (const t of buyers) await addToCart(v, 1, t).expect(201);
    const results = await Promise.all(
      buyers.map((t) => place(t, checkoutBody())),
    );
    const won = results.filter((r) => r.status === 201);
    expect(won).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);
    expect(await stockOf(v)).toBe(0);
    const sales = await prisma.stockMovement.count({
      where: { variantId: v, type: 'SALE' },
    });
    expect(sales).toBe(3);
  });

  it('refuses a stale basket and an unavailable item', async () => {
    const v = await makeVariant(100, 1);
    const tok = token();
    await addToCart(v, 1, tok).expect(201);
    await prisma.productVariant.update({
      where: { id: v },
      data: { stockQuantity: 0 },
    });
    const cart = data(
      await api().get(`${API}/cart`).set('x-cart-token', tok).expect(200),
    );
    expect(cart.canCheckout).toBe(false);
    await place(tok, checkoutBody()).expect(409);
    await addToCart(v, 1, token()).expect(409);
  });

  /** The first date the server offers this basket. */
  const firstDate = async (tok: string) => {
    const q = data(
      await api()
        .post(`${API}/checkout/quote`)
        .set('x-cart-token', tok)
        .send({ thanaId })
        .expect(200),
    );
    expect(q.needsDeliveryDate).toBe(true);
    return q.deliveryDates as string[];
  };

  it('does not claim stock for made-to-order items, and needs a delivery date', async () => {
    const v = await makeVariant(1200, null, { mode: 'MADE_TO_ORDER' });
    const tok = token();
    await addToCart(v, 3, tok).expect(201);
    await place(tok, checkoutBody()).expect(400); // no date
    const dates = await firstDate(tok);
    const o = data(
      await place(tok, checkoutBody({ deliveryDate: dates[0] })).expect(201),
    );
    expect(o.deliveryDate.slice(0, 10)).toBe(dates[0]);
    expect(await prisma.stockMovement.count({ where: { orderId: o.id } })).toBe(
      0,
    );
  });

  describe('production capacity and delivery dates', () => {
    const makeMade = async () => {
      const v = await makeVariant(900, null, { mode: 'MADE_TO_ORDER' });
      const row = await prisma.productVariant.findUniqueOrThrow({
        where: { id: v },
      });
      return { v, productId: row.productId };
    };
    const rule = async (productId: string, dailyMax: number) =>
      data(
        await api()
          .post(`${API}/admin/capacity-rules`)
          .set(bearer(owner))
          .send({
            name: `Cakes ${randomBytes(2).toString('hex')}`,
            scope: 'PRODUCT',
            productId,
            dailyMax,
          })
          .expect(201),
      );

    it('refuses too-soon and closed days, and offers only days with room', async () => {
      const { v, productId } = await makeMade();
      await rule(productId, 3);
      const tok = token();
      await addToCart(v, 3, tok);
      const dates = await firstDate(tok);
      const today = new Date(Date.now() + 6 * 3_600_000)
        .toISOString()
        .slice(0, 10);
      await place(tok, checkoutBody({ deliveryDate: today })).expect(422);
      await place(tok, checkoutBody({ deliveryDate: '2026-02-30' })).expect(
        400,
      );

      // Close the first offered day: it disappears and is refused.
      const closed = data(
        await api()
          .post(`${API}/admin/blackout-dates`)
          .set(bearer(owner))
          .send({ date: dates[0], reason: 'Staff holiday' })
          .expect(201),
      );
      try {
        expect(await firstDate(tok)).not.toContain(dates[0]);
        await place(tok, checkoutBody({ deliveryDate: dates[0] })).expect(422);
      } finally {
        await api()
          .delete(`${API}/admin/blackout-dates/${closed.id}`)
          .set(bearer(owner))
          .expect(200);
      }

      // Fill the day: 3 of 3 → the day is no longer offered to the next basket.
      await place(tok, checkoutBody({ deliveryDate: dates[0] })).expect(201);
      const t2 = token();
      await addToCart(v, 1, t2);
      expect(await firstDate(t2)).not.toContain(dates[0]);
      await place(t2, checkoutBody({ deliveryDate: dates[0] })).expect(409);
    });

    it('never overbooks: 6 parallel buyers for 2 cakes a day → exactly 2, and a cancel frees one', async () => {
      const { v, productId } = await makeMade();
      const r = await rule(productId, 2);
      const buyers = Array.from({ length: 6 }, () => token());
      for (const t of buyers) await addToCart(v, 1, t).expect(201);
      const date = (await firstDate(buyers[0]))[0];
      const results = await Promise.all(
        buyers.map((t) => place(t, checkoutBody({ deliveryDate: date }))),
      );
      const won = results.filter((x) => x.status === 201);
      expect(won).toHaveLength(2);
      expect(results.filter((x) => x.status === 409)).toHaveLength(4);
      const usage = data(
        await api()
          .get(`${API}/admin/capacity-rules/${r.id}/usage`)
          .query({ from: date, to: date })
          .set(bearer(owner))
          .expect(200),
      );
      expect(usage.days).toEqual([{ date, used: 2, left: 0 }]);

      await api()
        .patch(`${API}/admin/orders/${data(won[0]).id}/status`)
        .set(bearer(owner))
        .send({ status: 'CANCELLED', note: 'Customer asked' })
        .expect(200);
      const after = data(
        await api()
          .get(`${API}/admin/capacity-rules/${r.id}/usage`)
          .query({ from: date, to: date })
          .set(bearer(owner))
          .expect(200),
      );
      expect(after.days[0].used).toBe(1);
      const t = token();
      await addToCart(v, 1, t);
      await place(t, checkoutBody({ deliveryDate: date })).expect(201);
    });

    it('is managed with inventory permissions only', async () => {
      const customer = await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Rafi Ahmed',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201);
      await api()
        .get(`${API}/admin/capacity-rules`)
        .set(bearer(data(customer).accessToken))
        .expect(403);
      await api()
        .post(`${API}/admin/capacity-rules`)
        .set(bearer(owner))
        .send({ name: 'Bad', scope: 'PRODUCT', dailyMax: 1 })
        .expect(400);
    });
  });

  it('refuses an area we do not deliver to', async () => {
    const v = await makeVariant(100, 5);
    const tok = token();
    await addToCart(v, 1, tok);
    const off = await prisma.thana.findFirstOrThrow({
      where: { id: { not: thanaId } },
    });
    await prisma.thana.update({
      where: { id: off.id },
      data: { isActive: false },
    });
    try {
      await api()
        .post(`${API}/checkout/quote`)
        .set('x-cart-token', tok)
        .send({ thanaId: off.id })
        .expect(422);
    } finally {
      await prisma.thana.update({
        where: { id: off.id },
        data: { isActive: true },
      });
    }
  });

  describe('coupons', () => {
    const code = `T${run}`.toUpperCase();
    let couponId: string;
    beforeAll(async () => {
      const res = await api()
        .post(`${API}/admin/coupons`)
        .set(bearer(owner))
        .send({
          code: code.toLowerCase(),
          type: 'PERCENT',
          value: 15,
          maxDiscount: 100,
          minSubtotal: 300,
          usageLimit: 2,
          perCustomerLimit: 1,
        })
        .expect(201);
      couponId = data(res).id;
      expect(data(res).code).toBe(code);
    });

    it('discounts, caps, and respects the minimum', async () => {
      const v = await makeVariant(1000, 50);
      const tok = token();
      await addToCart(v, 1, tok);
      const q = data(
        await api()
          .post(`${API}/checkout/quote`)
          .set('x-cart-token', tok)
          .send({ thanaId, couponCode: code })
          .expect(200),
      );
      expect(q.coupon.applied).toBe(true);
      expect(q.discountTotal).toBe('100'); // 15 % = 150, capped at 100
      expect(q.total).toBe('1000');

      const small = await makeVariant(100, 50);
      const t2 = token();
      await addToCart(small, 1, t2);
      const q2 = data(
        await api()
          .post(`${API}/checkout/quote`)
          .set('x-cart-token', t2)
          .send({ thanaId, couponCode: code })
          .expect(200),
      );
      expect(q2.coupon.applied).toBe(false);
      expect(q2.coupon.message).toMatch(/minimum/i);
    });

    it('is used once per customer and at most usageLimit times, then freed by a cancel', async () => {
      const v = await makeVariant(1000, 50);
      const a = token();
      await addToCart(v, 1, a);
      const first = data(
        await place(a, checkoutBody({ couponCode: code })).expect(201),
      );
      expect(first.discountTotal).toBe('100');
      expect(
        (await prisma.coupon.findUniqueOrThrow({ where: { id: couponId } }))
          .usedCount,
      ).toBe(1);

      // Same phone again → per-customer limit.
      const b = token();
      await addToCart(v, 1, b);
      await place(b, checkoutBody({ couponCode: code })).expect(422);

      // A different customer (phone and address) works; then the limit of 2
      // is reached.
      const other = (extra: object = {}) => {
        const p = freshPhone();
        return checkoutBody({
          customerPhone: p,
          address: {
            recipientName: 'Ayesha',
            phone: p,
            thanaId,
            line1: `House ${p.slice(-6)}, Road 9`,
          },
          couponCode: code,
          ...extra,
        });
      };
      const c = token();
      await addToCart(v, 1, c);
      await place(c, other()).expect(201);
      const d = token();
      await addToCart(v, 1, d);
      await place(d, other()).expect(422);

      // Cancelling the first order (as staff) frees a use.
      await api()
        .patch(`${API}/admin/orders/${first.id}/status`)
        .set(bearer(owner))
        .send({ status: 'CANCELLED', note: 'Customer asked' })
        .expect(200);
      expect(
        (await prisma.coupon.findUniqueOrThrow({ where: { id: couponId } }))
          .usedCount,
      ).toBe(1);
      await place(d, other()).expect(201);
    });

    it('counts the same address or browser as the same customer (D-94)', async () => {
      const once = `O${run}`.toUpperCase();
      await api()
        .post(`${API}/admin/coupons`)
        .set(bearer(owner))
        .send({ code: once, type: 'FIXED', value: 50, perCustomerLimit: 1 })
        .expect(201);
      const v = await makeVariant(500, 50);
      const visitor = randomBytes(16).toString('hex');
      const order = async (o: { line1: string; visitorId?: string }) => {
        const p = freshPhone();
        const tok = token();
        await addToCart(v, 1, tok);
        return place(
          tok,
          checkoutBody({
            customerPhone: p,
            address: {
              recipientName: 'Rafi',
              phone: p,
              thanaId,
              line1: o.line1,
            },
            couponCode: once,
            ...(o.visitorId
              ? {
                  attribution: {
                    visitorId: o.visitorId,
                    sessionId: randomBytes(16).toString('hex'),
                  },
                }
              : {}),
          }),
        );
      };
      const street = `Flat ${run}, Lake Road`;
      expect((await order({ line1: street, visitorId: visitor })).status).toBe(
        201,
      );
      // New phone, same street typed differently → same household.
      const again = await order({ line1: `flat ${run} lake road.` });
      expect(again.status).toBe(422);
      expect(again.body.message).toMatch(/already used/i);
      // New phone and street, same browser → same customer.
      expect(
        (await order({ line1: `House ${run}, Road 3`, visitorId: visitor }))
          .status,
      ).toBe(422);
      // Nothing shared → a new customer.
      expect((await order({ line1: `House ${run}, Road 4` })).status).toBe(201);
      const rows = await prisma.couponRedemption.findMany({
        where: { coupon: { code: once } },
      });
      expect(rows).toHaveLength(2);
      for (const r of rows) {
        expect(r.phoneKey).toMatch(/^[0-9a-f]{32}$/);
        expect(r.addressKey).toMatch(/^[0-9a-f]{32}$/); // hashed, never the street
      }
      expect(rows.filter((r) => r.visitorKey)).toHaveLength(1);
    });

    it('free-delivery coupons waive only the delivery fee', async () => {
      const fd = `F${run}`.toUpperCase();
      await api()
        .post(`${API}/admin/coupons`)
        .set(bearer(owner))
        .send({ code: fd, type: 'FREE_DELIVERY', value: 0 })
        .expect(201);
      const v = await makeVariant(400, 10);
      const tok = token();
      await addToCart(v, 1, tok);
      const q = data(
        await api()
          .post(`${API}/checkout/quote`)
          .set('x-cart-token', tok)
          .send({ thanaId, couponCode: fd })
          .expect(200),
      );
      expect(q.deliveryFee).toBe('0');
      expect(q.discountTotal).toBe('0');
      expect(q.total).toBe('400');
    });
  });

  describe('accounts', () => {
    const register = async () => {
      const res = await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Nadia Karim',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201);
      return {
        token: data(res).accessToken as string,
        id: data(res).user.id as string,
      };
    };

    it('merges a guest basket into the account on sign-in, summing and capping by stock', async () => {
      const a = await makeVariant(200, 4);
      const b = await makeVariant(300, 10);
      const user = await register();
      await api()
        .post(`${API}/cart/items`)
        .set(bearer(user.token))
        .send({ variantId: a, quantity: 3 })
        .expect(201);

      const guest = token();
      await addToCart(a, 3, guest).expect(201);
      await addToCart(b, 1, guest).expect(201);

      const merged = data(
        await api()
          .get(`${API}/cart`)
          .set(bearer(user.token))
          .set('x-cart-token', guest)
          .expect(200),
      );
      const byVariant = Object.fromEntries(
        merged.lines.map((l: any) => [l.variantId, l.quantity]),
      );
      expect(byVariant).toEqual({ [a]: 4, [b]: 1 }); // 3+3 capped at stock 4
      // The guest token is spent.
      const orphan = data(
        await api().get(`${API}/cart`).set('x-cart-token', guest).expect(200),
      );
      expect(orphan.lines).toHaveLength(0);
    });

    it('places an order, saves the new address, lists and cancels it, restoring stock', async () => {
      const v = await makeVariant(250, 5);
      const user = await register();
      await api()
        .post(`${API}/cart/items`)
        .set(bearer(user.token))
        .send({ variantId: v, quantity: 2 })
        .expect(201);
      const k = key();
      const res = await api()
        .post(`${API}/orders`)
        .set(bearer(user.token))
        .set('Idempotency-Key', k)
        .send(checkoutBody())
        .expect(201);
      const order = data(res);
      expect(order.userId).toBe(user.id);
      expect(order.addressId).toBeTruthy();
      expect(await stockOf(v)).toBe(3);

      const mine = data(
        await api().get(`${API}/orders`).set(bearer(user.token)).expect(200),
      );
      expect(mine.map((o: any) => o.id)).toContain(order.id);
      // Someone else cannot read it.
      const other = await register();
      await api()
        .get(`${API}/orders/${order.orderNumber}`)
        .set(bearer(other.token))
        .expect(404);

      await api()
        .post(`${API}/orders/${order.orderNumber}/cancel`)
        .set(bearer(user.token))
        .send({ reason: 'Changed my mind' })
        .expect(200);
      expect(await stockOf(v)).toBe(5);
      const moves = await prisma.stockMovement.findMany({
        where: { variantId: v },
        orderBy: { createdAt: 'asc' },
      });
      expect(moves.map((m) => m.type)).toEqual(['SALE', 'CANCEL_RESTORE']);
      // Not twice.
      await api()
        .post(`${API}/orders/${order.orderNumber}/cancel`)
        .set(bearer(user.token))
        .send({})
        .expect(409);
      expect(await stockOf(v)).toBe(5);
    });
  });

  describe('order status (console)', () => {
    it('follows the status map and refuses what a person may not do', async () => {
      const v = await makeVariant(100, 5);
      const tok = token();
      await addToCart(v, 1, tok);
      const o = data(await place(tok, checkoutBody()).expect(201));
      const patch = (status: string, note?: string, as = owner) =>
        api()
          .patch(`${API}/admin/orders/${o.id}/status`)
          .set(bearer(as))
          .send({ status, note });

      await patch('SHIPPED').expect(409); // skips CONFIRMED…
      await patch('RETURNED').expect(400); // never by hand
      await patch('CONFIRMED').expect(200);
      await patch('CONFIRMED').expect(409); // already
      const detail = data(
        await api()
          .get(`${API}/admin/orders/${o.id}`)
          .set(bearer(owner))
          .expect(200),
      );
      expect(detail.nextStatuses).toEqual(['PROCESSING', 'CANCELLED']);
      expect(detail.events.map((e: any) => e.toStatus)).toEqual([
        'PENDING',
        'CONFIRMED',
      ]);

      // A customer cannot use the console.
      const customer = await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Rafi Ahmed',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201);
      await patch('PROCESSING', undefined, data(customer).accessToken).expect(
        403,
      );
    });

    it('holds a repeat of an order just placed, never refusing it (D-61)', async () => {
      const v = await makeVariant(150, 20);
      const phone = freshPhone();
      const order = async (quantity: number, line1 = 'House 12, Road 5') => {
        const tok = token();
        await addToCart(v, quantity, tok).expect(201);
        return data(
          await place(
            tok,
            checkoutBody({
              customerPhone: phone,
              address: {
                recipientName: 'Ayesha',
                phone,
                thanaId,
                line1,
                postalCode: '1212',
              },
            }),
          ).expect(201),
        );
      };
      const heldOf = async (id: string) =>
        await prisma.order.findUniqueOrThrow({
          where: { id },
          select: { holdReason: true, heldById: true },
        });

      const first = await order(2);
      expect((await heldOf(first.id)).holdReason).toBeNull();
      // The same basket to the same address (written differently): placed,
      // and held for a person, naming the first order.
      const again = await order(2, 'house 12 road-5');
      expect(again.orderNumber).not.toBe(first.orderNumber);
      expect(await heldOf(again.id)).toEqual({
        holdReason: expect.stringContaining(
          `Possible duplicate of ${first.orderNumber}`,
        ),
        heldById: 'system',
      });
      const timeline = data(
        await api()
          .get(`${API}/admin/orders/${again.id}`)
          .set(bearer(owner))
          .expect(200),
      );
      expect(timeline.events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: 'HOLD_PLACED', actorType: 'SYSTEM' }),
        ]),
      );
      // The customer sees an ordinary order.
      const seen = data(
        await api()
          .get(`${API}/orders/track`)
          .query({ number: again.orderNumber, phone })
          .expect(200),
      );
      expect(JSON.stringify(seen)).not.toMatch(/duplicate|hold/i);

      // A different basket is a different order.
      expect((await heldOf((await order(3)).id)).holdReason).toBeNull();

      // Off at 0 minutes.
      const set = (minutes: number) =>
        api()
          .patch(`${API}/settings`)
          .set(bearer(owner))
          .send({ values: { 'order.duplicateWindowMinutes': minutes } })
          .expect(200);
      await set(0);
      try {
        expect((await heldOf((await order(2)).id)).holdReason).toBeNull();
      } finally {
        await set(30);
      }
    });

    it('holds an order: only confirm or end it until released, and the customer never sees why (D-57)', async () => {
      const v = await makeVariant(100, 5);
      const tok = token();
      await addToCart(v, 1, tok);
      const o = data(await place(tok, checkoutBody()).expect(201));
      const url = `${API}/admin/orders/${o.id}`;
      const patch = (status: string, note?: string) =>
        api().patch(`${url}/status`).set(bearer(owner)).send({ status, note });

      await api()
        .post(`${url}/hold`)
        .set(bearer(owner))
        .send({ reason: 'x' })
        .expect(400); // a reason, please
      const held = data(
        await api()
          .post(`${url}/hold`)
          .set(bearer(owner))
          .send({ reason: 'Call to check the address' })
          .expect(200),
      );
      expect(held.holdReason).toBe('Call to check the address');
      expect(held.canHold).toBe(false);
      expect(held.nextStatuses).toEqual(['CONFIRMED', 'REJECTED', 'CANCELLED']);
      await api()
        .post(`${url}/hold`)
        .set(bearer(owner))
        .send({ reason: 'Again' })
        .expect(409);

      // Confirming is allowed; making it up is not.
      await patch('CONFIRMED').expect(200);
      const refused = await patch('PROCESSING').expect(409);
      expect(refused.body.message).toContain('on hold');
      const afterRefusal = data(
        await api().get(url).set(bearer(owner)).expect(200),
      );
      expect(afterRefusal.nextStatuses).toEqual(['CANCELLED']);

      // The customer sees the order, never the hold.
      const tracked = data(
        await api()
          .get(`${API}/orders/track`)
          .query({ number: o.orderNumber, phone })
          .expect(200),
      );
      expect(tracked).not.toHaveProperty('holdReason');
      expect(tracked).not.toHaveProperty('heldAt');
      expect(JSON.stringify(tracked)).not.toContain('check the address');
      expect(tracked.events.map((e: any) => e.type)).not.toContain(
        'HOLD_PLACED',
      );

      // Released, it moves on; the timeline keeps both steps.
      await api()
        .post(`${url}/release`)
        .set(bearer(owner))
        .send({ note: 'Address confirmed by phone' })
        .expect(200);
      await api()
        .post(`${url}/release`)
        .set(bearer(owner))
        .send({})
        .expect(409);
      await patch('PROCESSING').expect(200);
      const types = data(
        await api().get(url).set(bearer(owner)).expect(200),
      ).events.map((e: any) => e.type);
      expect(types).toEqual(
        expect.arrayContaining(['HOLD_PLACED', 'HOLD_RELEASED']),
      );

      // Ending a held order ends the hold with it.
      await api()
        .post(`${url}/hold`)
        .set(bearer(owner))
        .send({ reason: 'Customer asked us to wait' })
        .expect(200);
      await patch('CANCELLED', 'Customer cancelled by phone').expect(200);
      const row = await prisma.order.findUniqueOrThrow({ where: { id: o.id } });
      expect(row.heldAt).toBeNull();
      expect(row.holdReason).toBeNull();

      // The database refuses half a hold.
      await expect(
        prisma.order.update({
          where: { id: o.id },
          data: { heldAt: new Date() },
        }),
      ).rejects.toThrow();
    });

    it('the ledger and timeline are append-only', async () => {
      const row = await prisma.stockMovement.findFirstOrThrow();
      await expect(
        prisma.stockMovement.update({
          where: { id: row.id },
          data: { reason: 'x' },
        }),
      ).rejects.toThrow();
      const ev = await prisma.orderEvent.findFirstOrThrow();
      await expect(
        prisma.orderEvent.delete({ where: { id: ev.id } }),
      ).rejects.toThrow();
    });
  });

  describe('cash on delivery settlement', () => {
    it('records cash once, only after dispatch, with a payment row', async () => {
      const v = await makeVariant(300, 5);
      const tok = token();
      await addToCart(v, 1, tok);
      const o = data(await place(tok, checkoutBody()).expect(201));
      const cash = (ref: string) =>
        api()
          .post(`${API}/admin/orders/${o.id}/cash`)
          .set(bearer(owner))
          .send({ reference: ref });
      const to = (status: string) =>
        api()
          .patch(`${API}/admin/orders/${o.id}/status`)
          .set(bearer(owner))
          .send({ status })
          .expect(200);

      await cash('SHEET-1').expect(409); // still PENDING
      for (const s of ['CONFIRMED', 'PROCESSING', 'READY_TO_SHIP', 'SHIPPED'])
        await to(s);
      await cash('x').expect(400); // reference too short
      const paid = data(await cash('SHEET-1').expect(200));
      expect(paid.paymentStatus).toBe('PAID');
      await cash('SHEET-1').expect(409); // not twice
      const rows = await prisma.payment.findMany({ where: { orderId: o.id } });
      expect(rows).toEqual([
        expect.objectContaining({
          status: 'PAID',
          method: 'COD',
          reference: 'SHEET-1',
        }),
      ]);
      expect(rows[0].amount.toString()).toBe(o.total);
    });
  });

  describe('inventory adjustment', () => {
    it('is compare-and-set, needs a reason, and writes a movement', async () => {
      const v = await makeVariant(100, 10);
      const adj = (b: object, as = owner) =>
        api()
          .post(`${API}/admin/inventory/${v}/adjust`)
          .set(bearer(as))
          .send(b);
      await adj({ expected: 10, delta: 5, reason: 'x' }).expect(400); // reason too short
      await adj({ expected: 10, delta: 5, reason: 'Received delivery' }).expect(
        200,
      );
      await adj({ expected: 10, delta: 5, reason: 'Stale screen' }).expect(409);
      await adj({ expected: 15, delta: -20, reason: 'Too much' }).expect(400);
      expect(await stockOf(v)).toBe(15);
      const { sku } = await prisma.productVariant.findUniqueOrThrow({
        where: { id: v },
      });
      const list = data(
        await api()
          .get(`${API}/admin/inventory`)
          .query({ low: 'false', q: sku })
          .set(bearer(owner))
          .expect(200),
      );
      expect(list).toEqual([
        expect.objectContaining({ variantId: v, stock: 15 }),
      ]);
      const low = data(
        await api()
          .get(`${API}/admin/inventory`)
          .query({ low: 'true', q: sku })
          .set(bearer(owner))
          .expect(200),
      );
      expect(low).toEqual([]); // 15 is above the default alert level
    });
  });

  describe('notifications (outbox)', () => {
    it('queues on placement, sends after the response, and never twice', async () => {
      const notifications = ctx.app.get(NotificationService);
      const v = await makeVariant(100, 5);
      const tok = token();
      await addToCart(v, 1, tok);
      const email = `buyer-${randomBytes(4).toString('hex')}@e2e.nasch.local`;
      const phone = freshPhone();
      const k = key();
      const o = data(
        await place(
          tok,
          checkoutBody({ customerEmail: email, customerPhone: phone }),
          k,
        )
          .set('Accept-Language', 'en')
          .expect(201),
      );
      // Queued, not yet sent: the order did not wait for it.
      const queued = await prisma.notification.findMany({
        where: { dedupeKey: { startsWith: `order:${o.id}:placed` } },
      });
      expect(queued.map((n) => n.channel).sort()).toEqual(['EMAIL', 'SMS']);
      expect(queued.every((n) => n.status === 'PENDING')).toBe(true);

      while ((await notifications.dispatchDue()) > 0);
      const text = await mailTo(email);
      expect(text).toContain(o.orderNumber);
      expect(
        ctx.sms.sent.some(
          (s) =>
            s.phone === `+88${phone}` &&
            s.text.includes(o.orderNumber) &&
            /\/order\/NSC-\d+\?t=[A-Za-z0-9_-]{22}/.test(s.text),
        ),
      ).toBe(true);
      expect(
        (
          await prisma.notification.findMany({
            where: { dedupeKey: { startsWith: `order:${o.id}` } },
          })
        ).every((n) => n.status === 'SENT'),
      ).toBe(true);

      // A replay of the same order request queues nothing new. (The same body:
      // a key replayed with another customer's phone gets no order back.)
      await place(
        tok,
        checkoutBody({ customerEmail: email, customerPhone: phone }),
        k,
      ).expect(200);
      expect(
        await prisma.notification.count({
          where: { dedupeKey: { startsWith: `order:${o.id}:placed` } },
        }),
      ).toBe(2);

      // A status change queues its own message, once.
      await api()
        .patch(`${API}/admin/orders/${o.id}/status`)
        .set(bearer(owner))
        .send({ status: 'CONFIRMED' })
        .expect(200);
      expect(
        await prisma.notification.count({
          where: {
            dedupeKey: { startsWith: `order:${o.id}:status:CONFIRMED` },
          },
        }),
      ).toBe(2);
    });

    it('retries with backoff, gives up after the last attempt, and can be retried by hand', async () => {
      const notifications = ctx.app.get(NotificationService);
      await notifications.notify({
        key: `bad:${run}:${key()}`,
        channel: 'EMAIL',
        to: 'x@e2e.nasch.local',
        template: 'NOPE',
        locale: 'en',
        data: { name: 'x', orderNumber: 'NSC-0', total: '0' },
      });
      const row = await prisma.notification.findFirstOrThrow({
        where: { template: 'NOPE', status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
      });
      let now = new Date();
      for (let i = 0; i < 5; i++) {
        await notifications.dispatchDue(now);
        now = new Date(now.getTime() + 3 * 3_600_000);
      }
      const failed = await prisma.notification.findUniqueOrThrow({
        where: { id: row.id },
      });
      expect(failed.status).toBe('FAILED');
      expect(failed.attempts).toBe(5);
      expect(failed.lastError).toMatch(/Unknown notification template/);
      await api()
        .post(`${API}/admin/notifications/${row.id}/retry`)
        .set(bearer(owner))
        .expect(200);
      expect(
        (await prisma.notification.findUniqueOrThrow({ where: { id: row.id } }))
          .status,
      ).toBe('PENDING');
      await api()
        .post(`${API}/admin/notifications/${row.id}/retry`)
        .set(bearer(owner))
        .expect(409);
      await prisma.notification.delete({ where: { id: row.id } });
    });

    it('is for staff with notifications.manage only', async () => {
      const customer = await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Rafi Ahmed',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201);
      await api()
        .get(`${API}/admin/notifications`)
        .set(bearer(data(customer).accessToken))
        .expect(403);
      await api()
        .get(`${API}/admin/notifications`)
        .set(bearer(owner))
        .expect(200);
    });
  });

  describe('console: notes, bulk changes, export', () => {
    const placeOne = async (name = 'Ayesha Rahman') => {
      const v = await makeVariant(200, 5);
      const tok = token();
      await addToCart(v, 1, tok);
      return data(
        await place(tok, checkoutBody({ customerName: name })).expect(201),
      );
    };

    it('keeps staff notes on the timeline and away from the customer', async () => {
      const o = await placeOne();
      await api()
        .post(`${API}/admin/orders/${o.id}/notes`)
        .set(bearer(owner))
        .send({ note: 'x' })
        .expect(400);
      const after = data(
        await api()
          .post(`${API}/admin/orders/${o.id}/notes`)
          .set(bearer(owner))
          .send({ note: 'Customer asked for a 5pm call' })
          .expect(201),
      );
      expect(
        after.events.some(
          (e: any) =>
            e.type === 'NOTE' && e.note === 'Customer asked for a 5pm call',
        ),
      ).toBe(true);
      const seen = data(
        await api()
          .get(`${API}/orders/track`)
          .query({ number: o.orderNumber, phone })
          .expect(200),
      );
      expect(seen.events.some((e: any) => e.type === 'NOTE')).toBe(false);
      expect(JSON.stringify(seen)).not.toContain('5pm call');
    });

    it('moves many orders at once, each by the status map', async () => {
      const a = await placeOne();
      const b = await placeOne();
      await api()
        .patch(`${API}/admin/orders/${b.id}/status`)
        .set(bearer(owner))
        .send({ status: 'CONFIRMED' })
        .expect(200);
      const res = data(
        await api()
          .post(`${API}/admin/orders/bulk-status`)
          .set(bearer(owner))
          .send({ ids: [a.id, b.id], status: 'CONFIRMED' })
          .expect(200),
      );
      expect(res.updated).toBe(1);
      expect(res.failed).toBe(1);
      expect(res.results.find((r: any) => r.id === b.id).ok).toBe(false);
      expect(
        (await prisma.order.findUniqueOrThrow({ where: { id: a.id } })).status,
      ).toBe('CONFIRMED');
      await api()
        .post(`${API}/admin/orders/bulk-status`)
        .set(bearer(owner))
        .send({ ids: [], status: 'CONFIRMED' })
        .expect(400);
    });

    it('exports a Dhaka-day range as safe CSV', async () => {
      const o = await placeOne('=HYPERLINK("evil")');
      const today = new Date(Date.now() + 6 * 3_600_000)
        .toISOString()
        .slice(0, 10);
      const res = await api()
        .get(`${API}/admin/orders/export`)
        .query({ from: today, to: today })
        .set(bearer(owner))
        .expect(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toContain('attachment');
      const text = res.text;
      expect(text.charCodeAt(0)).toBe(0xfeff);
      const line = text.split('\r\n').find((l) => l.startsWith(o.orderNumber));
      expect(line).toBeDefined();
      expect(line).toContain(`"'=HYPERLINK(""evil"")"`);
      await api()
        .get(`${API}/admin/orders/export`)
        .query({ from: today, to: '2020-01-01' })
        .set(bearer(owner))
        .expect(400);
      await api()
        .get(`${API}/admin/orders/export`)
        .query({ from: '2026-01-01', to: '2026-12-31' })
        .set(bearer(owner))
        .expect(400);
      const user = (
        data(
          await api()
            .post(`${API}/auth/register`)
            .send({
              fullName: 'Nadia Karim',
              phone: freshPhone(),
              password: 'Sweet-Treats-9',
            })
            .expect(201),
        ) as { accessToken: string }
      ).accessToken;
      await api()
        .get(`${API}/admin/orders/export`)
        .query({ from: today, to: today })
        .set(bearer(user))
        .expect(403);
    });

    it('filters by payment, place, day and total, and keeps team queues with live counts (D-59)', async () => {
      const who = `Queue Probe ${randomBytes(3).toString('hex')}`;
      const placeAt = async (price: number) => {
        const v = await makeVariant(price, 5);
        const tok = token();
        await addToCart(v, 1, tok);
        return data(
          await place(tok, checkoutBody({ customerName: who })).expect(201),
        );
      };
      const small = await placeAt(200);
      const big = await placeAt(900);
      const list = async (query: object, status = 200) =>
        (
          await api()
            .get(`${API}/admin/orders`)
            .query({ searchTerm: who, ...query })
            .set(bearer(owner))
            .expect(status)
        ).body;
      const ids = async (query: object) =>
        (await list(query)).data.map((o: any) => o.id).sort();

      const today = dhakaDate(new Date());
      const yesterday = dhakaDate(new Date(Date.now() - 86_400_000));
      const thana = await prisma.thana.findUniqueOrThrow({
        where: { id: thanaId },
      });
      const elsewhere = await prisma.district.findFirstOrThrow({
        where: { id: { not: thana.districtId } },
      });

      expect(await ids({})).toEqual([small.id, big.id].sort());
      expect(await ids({ minTotal: '500' })).toEqual([big.id]);
      expect(await ids({ maxTotal: String(small.total) })).toEqual([small.id]);
      expect(await ids({ from: today, to: today })).toHaveLength(2);
      expect(await ids({ to: yesterday })).toEqual([]);
      expect(
        await ids({ paymentStatus: 'UNPAID', paymentMethod: 'COD' }),
      ).toHaveLength(2);
      expect(await ids({ paymentStatus: 'PAID' })).toEqual([]);
      expect(await ids({ districtId: thana.districtId })).toHaveLength(2);
      expect(await ids({ districtId: elsewhere.id })).toEqual([]);

      expect((await list({ from: today, to: yesterday }, 400)).message).toMatch(
        /not be after/,
      );
      await list({ minTotal: '12abc' }, 400);
      await list({ minTotal: '900', maxTotal: '100' }, 400);
      await list({ sortBy: 'total' }, 400);

      const created: string[] = [];
      try {
        const save = (body: object, status = 201) =>
          api()
            .post(`${API}/admin/order-queues`)
            .set(bearer(owner))
            .send(body)
            .expect(status);
        const q = data(
          await save({
            name: `  Big   COD ${who} `,
            filters: {
              searchTerm: who,
              minTotal: 500,
              held: false,
              paymentMethod: 'COD',
            },
          }),
        );
        created.push(q.id);
        expect(q).toMatchObject({
          name: `Big COD ${who}`,
          filters: { searchTerm: who, minTotal: '500', paymentMethod: 'COD' },
          count: 1,
        });
        expect(q.filters).not.toHaveProperty('held');

        await save(
          {
            name: `big cod ${who.toLowerCase()}`,
            filters: { status: 'PENDING' },
          },
          409,
        );
        expect(
          (
            await save(
              { name: `Empty ${who}`, filters: { searchTerm: ' ' } },
              400,
            )
          ).body.message,
        ).toMatch(/at least one filter/);
        await save({ name: `Bad ${who}`, filters: { pageNumber: 2 } }, 400);
        await save(
          { name: `Bad ${who}`, filters: { from: today, to: yesterday } },
          400,
        );

        // The count follows the orders: no stored number to go stale.
        await placeAt(1200);
        const mine = (rows: any[]) => rows.find((r) => r.id === q.id);
        const after = data(
          await api()
            .get(`${API}/admin/order-queues`)
            .set(bearer(owner))
            .expect(200),
        );
        expect(mine(after).count).toBe(2);

        // A stored filter that no longer passes is reported, not run.
        const broken = await prisma.orderQueue.create({
          data: {
            name: `Broken ${who}`,
            nameKey: `broken ${who.toLowerCase()}`,
            filters: { status: 'NOT_A_STATUS' },
          },
        });
        created.push(broken.id);
        const listed = data(
          await api()
            .get(`${API}/admin/order-queues`)
            .set(bearer(owner))
            .expect(200),
        );
        expect(mine(listed)).toBeDefined();
        expect(listed.find((r: any) => r.id === broken.id)).toMatchObject({
          count: null,
          problem: expect.stringMatching(/no longer apply/),
        });
        // The database keeps the name key honest.
        await expect(
          prisma.orderQueue.create({
            data: { name: 'Mixed Case', nameKey: 'Mixed Case', filters: {} },
          }),
        ).rejects.toThrow();

        const user = data(
          await api()
            .post(`${API}/auth/register`)
            .send({
              fullName: 'Queue Peeker',
              phone: freshPhone(),
              password: 'Sweet-Treats-9',
            })
            .expect(201),
        ).accessToken as string;
        await api()
          .get(`${API}/admin/order-queues`)
          .set(bearer(user))
          .expect(403);
        await api()
          .get(`${API}/locations/admin/districts`)
          .set(bearer(user))
          .expect(403);
        const districts = data(
          await api()
            .get(`${API}/locations/admin/districts`)
            .set(bearer(owner))
            .expect(200),
        );
        expect(
          districts.find((d: any) => d.id === thana.districtId),
        ).toMatchObject({ isActive: true, division: expect.any(String) });
        await api()
          .delete(`${API}/admin/order-queues/${q.id}`)
          .set(bearer(user))
          .expect(403);

        await api()
          .delete(`${API}/admin/order-queues/${q.id}`)
          .set(bearer(owner))
          .expect(200);
        await api()
          .delete(`${API}/admin/order-queues/${q.id}`)
          .set(bearer(owner))
          .expect(404);
      } finally {
        await prisma.orderQueue.deleteMany({ where: { id: { in: created } } });
      }
    });
  });
});
