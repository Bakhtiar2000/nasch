import { randomBytes } from 'crypto';
import type { OrderStatus } from '../src/generated/prisma';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshEmail,
  freshPhone,
  mailTo,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('customer console: segments and tags (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const DAY = 86_400_000;
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const tagIds: string[] = [];

  /** A registered customer whose account is `ageDays` old. */
  const customer = async (label: string, ageDays = 0) => {
    const name = `${label} ${randomBytes(4).toString('hex')}`;
    const phone = freshPhone();
    const t = data(
      await api()
        .post(`${API}/auth/register`)
        .send({ fullName: name, phone, password: 'Sweet-Treats-9' })
        .expect(201),
    ).accessToken as string;
    const me = data(await api().get(`${API}/users/me`).set(bearer(t)));
    if (ageDays)
      await prisma.user.update({
        where: { id: me.id },
        data: { createdAt: ago(ageDays) },
      });
    return { t, id: me.id as string, name, phone };
  };

  /** An order row as the checkout would leave it, placed `daysAgo`. */
  const order = (
    c: { id: string; name: string; phone: string },
    daysAgo: number,
    status: OrderStatus = 'DELIVERED',
  ) =>
    prisma.order.create({
      data: {
        orderNumber: `E2E-${randomBytes(5).toString('hex').toUpperCase()}`,
        userId: c.id,
        customerName: c.name,
        customerPhone: c.phone,
        status,
        paymentMethod: 'COD',
        subtotal: 500,
        total: 500,
        thanaId,
        shippingAddress: { line1: 'House 1' },
        idempotencyKey: randomBytes(12).toString('hex'),
        placedAt: ago(daysAgo),
      },
    });

  const paid = (orderId: string, amount: number) =>
    prisma.payment.create({
      data: { orderId, method: 'COD', status: 'PAID', amount },
    });

  const find = async (name: string, query: object = {}) =>
    data(
      await api()
        .get(`${API}/admin/customers`)
        .query({ q: name, ...query })
        .set(bearer(owner))
        .expect(200),
    ).rows as { id: string; segments: string[]; spent: string }[];

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    await api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({
        values: {
          'segments.newWithinDays': 30,
          'segments.highValueMinSpend': 1000,
          'segments.frequentMinOrders': 3,
          'segments.frequentWithinDays': 90,
          'segments.atRiskAfterDays': 45,
          'segments.inactiveAfterDays': 90,
          'cartReminder.firstAfterHours': 3,
        },
      })
      .expect(200);
  });

  afterAll(async () => {
    await prisma.customerTag.deleteMany({ where: { id: { in: tagIds } } });
    await ctx.app.close();
  });

  it('puts each customer in the segments their history earns', async () => {
    const fresh = await customer('Fresh');
    expect((await find(fresh.name))[0].segments).toEqual(['new']);

    // Three orders this month, ৳1,500 received, ৳400 refunded → ৳1,100.
    const loyal = await customer('Loyal', 400);
    const o1 = await order(loyal, 5);
    await order(loyal, 10);
    await order(loyal, 20);
    await paid(o1.id, 800);
    const o2 = await order(loyal, 25);
    await paid(o2.id, 700);
    await prisma.refund.create({
      data: {
        orderId: o2.id,
        amount: 400,
        method: 'CASH',
        status: 'COMPLETED',
      },
    });
    // A pending refund is not money gone yet.
    await prisma.refund.create({
      data: { orderId: o1.id, amount: 300, method: 'CASH', status: 'PENDING' },
    });
    const [l] = await find(loyal.name);
    expect(l.spent).toBe('1100.00');
    expect(l.segments).toEqual(['returning', 'frequent', 'high_value']);

    // Two orders 2 months ago; a cancelled one last week does not count.
    const slipping = await customer('Slipping', 400);
    await order(slipping, 60);
    await order(slipping, 70);
    await order(slipping, 5, 'CANCELLED');
    expect((await find(slipping.name))[0].segments).toEqual([
      'returning',
      'at_risk',
    ]);

    // One order long ago, and a delivery that failed.
    const gone = await customer('Gone', 400);
    const old = await order(gone, 200, 'RETURNED');
    await prisma.returnRequest.create({
      data: {
        orderId: old.id,
        reason: 'DELIVERY_FAILED',
        status: 'COMPLETED',
        openedByStaff: true,
      },
    });
    expect((await find(gone.name))[0].segments).toEqual([
      'inactive',
      'failed_delivery',
    ]);

    // A basket untouched for 5 hours, no order since.
    const browsing = await customer('Browsing');
    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { stockQuantity: { gt: 0 }, product: { status: 'ACTIVE' } },
    });
    const cart = await prisma.cart.create({
      data: {
        userId: browsing.id,
        items: { create: { variantId: variant.id, quantity: 1 } },
      },
    });
    await prisma.$executeRaw`UPDATE "carts" SET "updatedAt" = ${new Date(Date.now() - 5 * 3_600_000)} WHERE "id" = ${cart.id}`;
    expect((await find(browsing.name))[0].segments).toEqual([
      'new',
      'abandoned_cart',
    ]);

    // Filtering by segment, and the rule follows the settings.
    expect(await find(loyal.name, { segment: 'high_value' })).toHaveLength(1);
    expect(await find(loyal.name, { segment: 'inactive' })).toHaveLength(0);
    await api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({ values: { 'segments.highValueMinSpend': 5000 } })
      .expect(200);
    expect(await find(loyal.name, { segment: 'high_value' })).toHaveLength(0);
    await api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({ values: { 'segments.highValueMinSpend': 1000 } })
      .expect(200);

    const all = data(
      await api().get(`${API}/admin/customers`).set(bearer(owner)).expect(200),
    );
    expect(all.counts.all).toBeGreaterThanOrEqual(5);
    expect(all.counts.at_risk).toBeGreaterThanOrEqual(1);
    // Staff and guest rows are never customers here.
    const staff = await prisma.user.findFirstOrThrow({
      where: { email: 'owner@e2e.nasch.local' },
    });
    await api()
      .get(`${API}/admin/customers/${staff.id}`)
      .set(bearer(owner))
      .expect(404);

    const csv = await api()
      .get(`${API}/admin/customers/export`)
      .query({ q: loyal.name })
      .set(bearer(owner))
      .expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(loyal.name);
    expect(csv.text).toContain('1100.00');
  });

  it('tags customers, one tag per name whatever the case', async () => {
    const key = randomBytes(3).toString('hex');
    const created = data(
      await api()
        .post(`${API}/admin/customer-tags`)
        .set(bearer(owner))
        .send({ name: `  VIP   ${key} ` })
        .expect(201),
    );
    tagIds.push(created.id);
    expect(created.name).toBe(`VIP ${key}`);
    await api()
      .post(`${API}/admin/customer-tags`)
      .set(bearer(owner))
      .send({ name: `vip ${key.toUpperCase()}` })
      .expect(409);
    await api()
      .post(`${API}/admin/customer-tags`)
      .set(bearer(owner))
      .send({ name: '   ' })
      .expect(400);

    const c = await customer('Tagged');
    const url = `${API}/admin/customers/${c.id}/tags/${created.id}`;
    await api().put(url).set(bearer(owner)).expect(200);
    const again = data(await api().put(url).set(bearer(owner)).expect(200));
    expect(again).toEqual([{ id: created.id, name: `VIP ${key}` }]);

    const tagged = data(
      await api()
        .get(`${API}/admin/customers`)
        .query({ tagId: created.id })
        .set(bearer(owner))
        .expect(200),
    ).rows as { id: string }[];
    expect(tagged.map((r) => r.id)).toEqual([c.id]);

    const detail = data(
      await api()
        .get(`${API}/admin/customers/${c.id}`)
        .set(bearer(owner))
        .expect(200),
    );
    expect(detail.tags).toHaveLength(1);
    expect(detail.marketing.sms.granted).toBe(false);
    expect(detail.recentOrders).toEqual([]);
    expect(detail).not.toHaveProperty('passwordHash');

    const list = data(
      await api()
        .get(`${API}/admin/customer-tags`)
        .set(bearer(owner))
        .expect(200),
    ) as { id: string; customers: number }[];
    expect(list.find((t) => t.id === created.id)?.customers).toBe(1);

    expect(
      data(await api().delete(url).set(bearer(owner)).expect(200)),
    ).toEqual([]);
    await api()
      .delete(`${API}/admin/customer-tags/${created.id}`)
      .set(bearer(owner))
      .expect(200);
    await api()
      .delete(`${API}/admin/customer-tags/${created.id}`)
      .set(bearer(owner))
      .expect(404);
    await api().put(url).set(bearer(owner)).expect(404);
  });

  it('lets viewers look but only managers tag; customers get nothing', async () => {
    const c = await customer('Shopper');
    await api().get(`${API}/admin/customers`).expect(401);
    await api().get(`${API}/admin/customers`).set(bearer(c.t)).expect(403);

    // Marketing Manager: customers.view without customers.manage.
    const email = freshEmail();
    const role = await prisma.teamRole.findUniqueOrThrow({
      where: { name: 'Marketing Manager' },
    });
    await api()
      .post(`${API}/team/invite`)
      .set(bearer(owner))
      .send({ fullName: 'Marketing Staff', email, roleId: role.id })
      .expect(201);
    const token = /token=([^\s&]+)/.exec(await mailTo(email))![1];
    await api()
      .post(`${API}/team/accept-invite`)
      .send({
        token: decodeURIComponent(token),
        password: 'Staff-Pass-Strong-3',
      })
      .expect(200);
    const staff = data(
      await api()
        .post(`${API}/auth/login`)
        .send({ identifier: email, password: 'Staff-Pass-Strong-3' })
        .expect(200),
    ).accessToken as string;

    await api().get(`${API}/admin/customers`).set(bearer(staff)).expect(200);
    await api()
      .get(`${API}/admin/customers/${c.id}`)
      .set(bearer(staff))
      .expect(200);
    await api()
      .post(`${API}/admin/customer-tags`)
      .set(bearer(staff))
      .send({ name: 'Nope' })
      .expect(403);
    const tag = data(
      await api()
        .post(`${API}/admin/customer-tags`)
        .set(bearer(owner))
        .send({ name: `Corporate ${randomBytes(3).toString('hex')}` })
        .expect(201),
    );
    tagIds.push(tag.id);
    await api()
      .put(`${API}/admin/customers/${c.id}/tags/${tag.id}`)
      .set(bearer(staff))
      .expect(403);
    await api()
      .get(`${API}/admin/customers`)
      .query({ segment: 'vip' })
      .set(bearer(owner))
      .expect(400);
  });
});
