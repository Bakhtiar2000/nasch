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

describe('returns and refunds (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  const api = () => ctx.http();
  const key = () => randomBytes(12).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;

  const makeVariant = async (
    price: number,
    stock: number,
    shelfLifeDays: number | null = null,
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
        shelfLifeDays,
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price,
            stockQuantity: stock,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    return p.variants[0].id;
  };

  const register = async () => {
    const res = await api()
      .post(`${API}/auth/register`)
      .send({
        fullName: 'Nadia Karim',
        phone: freshPhone(),
        password: 'Sweet-Treats-9',
      })
      .expect(201);
    return data(res).accessToken as string;
  };

  const body = {
    customerName: 'Nadia Karim',
    customerPhone: '01712345678',
    address: {
      recipientName: 'Nadia',
      phone: '01712345678',
      thanaId: '',
      line1: 'House 12, Road 5',
      postalCode: '1212',
    },
    paymentMethod: 'COD',
  };

  /** A customer's order for `qty` of `variantId`, moved along to `upTo`. */
  const order = async (
    user: string,
    variantId: string,
    qty: number,
    upTo: 'SHIPPED' | 'DELIVERED',
    cash = true,
  ) => {
    await api()
      .post(`${API}/cart/items`)
      .set(bearer(user))
      .send({ variantId, quantity: qty })
      .expect(201);
    const orderPhone = freshPhone();
    const o = data(
      await api()
        .post(`${API}/orders`)
        .set(bearer(user))
        .set('Idempotency-Key', key())
        .send({
          ...body,
          // A fresh number: a fixed one collects history and gets held (D-91).
          customerPhone: orderPhone,
          address: { ...body.address, phone: orderPhone, thanaId },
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
    if (cash)
      await api()
        .post(`${API}/admin/orders/${o.id}/cash`)
        .set(bearer(owner))
        .send({ reference: `SHEET-${o.orderNumber}` })
        .expect(200);
    if (upTo === 'DELIVERED') await to('DELIVERED');
    const full = await prisma.order.findUniqueOrThrow({
      where: { id: o.id },
      include: { items: true },
    });
    return full;
  };

  const stockOf = async (id: string) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } }))
      .stockQuantity;
  const statusOf = async (id: string) =>
    prisma.order.findUniqueOrThrow({ where: { id } });
  const admin = (path: string, payload: object = {}) =>
    api().post(`${API}/admin/returns/${path}`).set(bearer(owner)).send(payload);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('runs a partial return end to end: request, approve, receive, refund', async () => {
    const v = await makeVariant(300, 10);
    const user = await register();
    const o = await order(user, v, 3, 'DELIVERED');
    expect(await stockOf(v)).toBe(7);
    const line = o.items[0].id;
    const ask = (quantity: number, reason = 'CHANGED_MIND') =>
      api()
        .post(`${API}/orders/${o.orderNumber}/returns`)
        .set(bearer(user))
        .send({ reason, items: [{ orderItemId: line, quantity }] });

    await ask(4).expect(400); // more than was bought
    await ask(1, 'DELIVERY_FAILED').expect(422); // staff only
    const r = data(await ask(2).expect(201));
    expect(r.status).toBe('REQUESTED');
    expect((await statusOf(o.id)).status).toBe('RETURN_REQUESTED');
    await ask(1).expect(409); // one open return at a time

    // Someone else cannot see or open it.
    const other = await register();
    await api()
      .get(`${API}/orders/${o.orderNumber}/returns`)
      .set(bearer(other))
      .expect(404);
    const mine = data(
      await api()
        .get(`${API}/orders/${o.orderNumber}/returns`)
        .set(bearer(user))
        .expect(200),
    );
    expect(mine.map((x: any) => x.id)).toEqual([r.id]);

    // Change of mind: no delivery-fee refund.
    await admin(`${r.id}/approve`, { refundDelivery: true }).expect(400);
    await admin(`${r.id}/approve`).expect(200);
    await admin(`${r.id}/approve`).expect(409); // compare-and-set
    await admin(`${r.id}/complete`).expect(409); // not received yet
    await admin(`${r.id}/receive`, {
      items: [{ returnItemId: r.items[0].id, restock: true }],
    }).expect(200);
    expect(await stockOf(v)).toBe(9);
    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { variantId: v, type: 'RETURN' },
    });
    expect(movement.quantity).toBe(2);

    const due = data(
      await api()
        .get(`${API}/admin/returns/${r.id}`)
        .set(bearer(owner))
        .expect(200),
    );
    expect(due.refundDue).toBe('600');
    await admin(`${r.id}/complete`).expect(400); // how and reference
    await admin(`${r.id}/complete`, {
      method: 'GATEWAY',
      reference: 'TX-1',
    }).expect(400);
    const done = data(
      await admin(`${r.id}/complete`, {
        method: 'BKASH_MANUAL',
        reference: 'BK-7781',
      }).expect(200),
    );
    expect(done.status).toBe('COMPLETED');
    const after = await statusOf(o.id);
    expect(after.status).toBe('DELIVERED'); // one unit kept
    expect(after.paymentStatus).toBe('PARTIALLY_REFUNDED');
    const refunds = await prisma.refund.findMany({ where: { orderId: o.id } });
    expect(refunds).toHaveLength(1);
    expect(refunds[0].amount.toString()).toBe('600');

    // The last unit may still come back; two may not.
    await ask(2).expect(400);
    const second = data(await ask(1).expect(201));
    await admin(`${second.id}/reject`, {
      note: 'Opened, not as described',
    }).expect(200);
    expect((await statusOf(o.id)).status).toBe('DELIVERED');
    await admin(`${second.id}/reject`, { note: 'again' }).expect(409);
  });

  it('refuses a change-of-mind return of perishables but takes back a damaged one, unsold', async () => {
    const v = await makeVariant(500, 5, 3);
    const user = await register();
    const o = await order(user, v, 1, 'DELIVERED');
    const ask = (reason: string) =>
      api()
        .post(`${API}/orders/${o.orderNumber}/returns`)
        .set(bearer(user))
        .send({ reason, items: [{ orderItemId: o.items[0].id, quantity: 1 }] });
    await ask('CHANGED_MIND').expect(422);
    const r = data(await ask('DAMAGED').expect(201));
    await admin(`${r.id}/approve`, { refundDelivery: true }).expect(200);
    await admin(`${r.id}/receive`, {
      items: [{ returnItemId: r.items[0].id, restock: true }],
    }).expect(200);
    expect(await stockOf(v)).toBe(4); // written off, not back on sale
    const due = data(
      await api()
        .get(`${API}/admin/returns/${r.id}`)
        .set(bearer(owner))
        .expect(200),
    );
    expect(Number(due.refundDue)).toBe(500 + Number(o.deliveryFee));
    await admin(`${r.id}/complete`, {
      method: 'CASH',
      reference: 'DESK-12',
    }).expect(200);
    const after = await statusOf(o.id);
    expect(after.status).toBe('RETURNED');
    expect(after.paymentStatus).toBe('REFUNDED');
  });

  it('records a failed delivery: the parcel comes back, nothing was paid, nothing refunded', async () => {
    const v = await makeVariant(250, 5);
    const user = await register();
    const o = await order(user, v, 2, 'SHIPPED', false);
    // A customer cannot return what has not arrived.
    await api()
      .post(`${API}/orders/${o.orderNumber}/returns`)
      .set(bearer(user))
      .send({
        reason: 'CHANGED_MIND',
        items: [{ orderItemId: o.items[0].id, quantity: 1 }],
      })
      .expect(409);
    const r = data(
      await api()
        .post(`${API}/admin/orders/${o.id}/returns`)
        .set(bearer(owner))
        .send({
          reason: 'DELIVERY_FAILED',
          items: [{ orderItemId: o.items[0].id, quantity: 2 }],
        })
        .expect(201),
    );
    expect(r.status).toBe('APPROVED');
    await admin(`${r.id}/reject`, { note: 'nope' }).expect(400);
    await admin(`${r.id}/receive`, {
      items: [{ returnItemId: r.items[0].id, restock: true }],
    }).expect(200);
    expect(await stockOf(v)).toBe(5);
    await admin(`${r.id}/complete`).expect(200); // nothing owed
    const after = await statusOf(o.id);
    expect(after.status).toBe('RETURNED');
    expect(await prisma.refund.count({ where: { orderId: o.id } })).toBe(0);
  });

  it('is for staff with returns.manage only', async () => {
    const user = await register();
    await api().get(`${API}/admin/returns`).set(bearer(user)).expect(403);
    const list = data(
      await api().get(`${API}/admin/returns`).set(bearer(owner)).expect(200),
    );
    expect(Array.isArray(list)).toBe(true);
  });
});
