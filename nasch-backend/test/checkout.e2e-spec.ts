import { randomBytes } from 'crypto';
import { NotificationService } from '../src/main/notification/notification.service';
import { PrismaService } from '../src/prisma/prisma.service';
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

  const checkoutBody = (extra: object = {}) => ({
    customerName: 'Ayesha Rahman',
    customerPhone: '01712345678',
    address: {
      recipientName: 'Ayesha',
      phone: '01712345678',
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
      .query({ number: order.orderNumber, phone: '01712345678' })
      .expect(200);
    await api()
      .get(`${API}/orders/track`)
      .query({ number: order.orderNumber, phone: '01799999999' })
      .expect(404);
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

  it('does not claim stock for made-to-order items', async () => {
    const v = await makeVariant(1200, null, { mode: 'MADE_TO_ORDER' });
    const tok = token();
    await addToCart(v, 3, tok).expect(201);
    const o = data(await place(tok, checkoutBody()).expect(201));
    expect(await prisma.stockMovement.count({ where: { orderId: o.id } })).toBe(
      0,
    );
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

      // A different phone works; then the limit of 2 is reached.
      const other = (extra: object = {}) =>
        checkoutBody({
          customerPhone: freshPhone(),
          couponCode: code,
          ...extra,
        });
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
      const list = data(
        await api()
          .get(`${API}/admin/inventory`)
          .query({ low: 'false' })
          .set(bearer(owner))
          .expect(200),
      );
      expect(list.find((r: any) => r.variantId === v).stock).toBe(15);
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

      await notifications.dispatchDue();
      const text = await mailTo(email);
      expect(text).toContain(o.orderNumber);
      expect(
        ctx.sms.sent.some(
          (s) => s.phone === `+88${phone}` && s.text.includes(o.orderNumber),
        ),
      ).toBe(true);
      expect(
        (
          await prisma.notification.findMany({
            where: { dedupeKey: { startsWith: `order:${o.id}` } },
          })
        ).every((n) => n.status === 'SENT'),
      ).toBe(true);

      // A replay of the same order request queues nothing new.
      await place(tok, checkoutBody(), k).expect(200);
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
});
