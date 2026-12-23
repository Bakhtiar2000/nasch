import { randomBytes } from 'crypto';
import { AbandonedCartService } from '../src/main/abandoned-cart/abandoned-cart.service';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('abandoned basket reminders (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let carts: AbandonedCartService;
  let owner: string;
  let thanaId: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const HOUR = 3_600_000;

  const settings = (values: object) =>
    api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({ values })
      .expect(200);

  const variant = async () => {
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
        publishedAt: new Date(),
        translations: { create: [{ locale: 'en', name: `Fixture ${slug}` }] },
        variants: {
          create: {
            sku: slug.toUpperCase(),
            price: 350,
            stockQuantity: 50,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    return p.variants[0].id;
  };

  /** A signed-in customer who agreed to SMS offers. */
  const customer = async (consents = true) => {
    const t = data(
      await api()
        .post(`${API}/auth/register`)
        .send({
          fullName: 'Nadia Karim',
          phone: freshPhone(),
          password: 'Sweet-Treats-9',
        })
        .expect(201),
    ).accessToken as string;
    const me = data(
      await api().get(`${API}/users/me`).set(bearer(t)).expect(200),
    );
    await prisma.user.update({
      where: { id: me.id },
      data: { phoneVerifiedAt: new Date() },
    });
    if (consents)
      await api()
        .put(`${API}/users/me/marketing`)
        .set(bearer(t))
        .send({ sms: true })
        .expect(200);
    return { t, id: me.id as string, phone: me.phone as string };
  };

  const add = (t: string, variantId: string, quantity = 1) =>
    api()
      .post(`${API}/cart/items`)
      .set(bearer(t))
      .send({ variantId, quantity })
      .expect(201);

  /** Pretend the basket was last touched `hours` ago. */
  const idle = async (userId: string, hours: number) => {
    const at = new Date(Date.now() - hours * HOUR);
    await prisma.$executeRaw`UPDATE "carts" SET "updatedAt" = ${at} WHERE "userId" = ${userId}`;
  };

  const reminders = (phone: string) =>
    prisma.notification.findMany({
      where: { template: 'CART_REMINDER', recipient: phone },
      orderBy: { createdAt: 'asc' },
    });

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    carts = ctx.app.get(AbandonedCartService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await settings({ 'cartReminder.enabled': false });
    await ctx.app.close();
  });

  it('sends nothing while switched off', async () => {
    await settings({ 'cartReminder.enabled': false });
    const c = await customer();
    await add(c.t, await variant());
    await idle(c.id, 4);
    expect(await carts.sweep()).toBe(0);
    expect(await reminders(c.phone)).toHaveLength(0);
  });

  it('reminds a consenting customer on schedule, capped, and starts again when the basket changes', async () => {
    await settings({
      'cartReminder.enabled': true,
      'cartReminder.firstAfterHours': 3,
      'cartReminder.repeatAfterHours': 24,
      'cartReminder.maxReminders': 2,
      'cartReminder.stopAfterDays': 7,
    });
    const c = await customer();
    const v = await variant();
    await add(c.t, v, 2);
    await idle(c.id, 2);
    await carts.sweep();
    expect(await reminders(c.phone)).toHaveLength(0); // not yet

    await idle(c.id, 4);
    await carts.sweep();
    await carts.sweep();
    const first = await reminders(c.phone);
    expect(first).toHaveLength(1);
    expect(first[0].channel).toBe('SMS');
    expect(first[0].data).toMatchObject({ items: 2 });
    expect((first[0].data as any).link).toMatch(/\/cart$/);
    expect((first[0].data as any).unsubscribe).toBeUndefined();

    const later = (h: number) => new Date(Date.now() + h * HOUR);
    await carts.sweep(later(10));
    expect(await reminders(c.phone)).toHaveLength(1); // too soon
    await carts.sweep(later(25));
    expect(await reminders(c.phone)).toHaveLength(2);
    await carts.sweep(later(60));
    expect(await reminders(c.phone)).toHaveLength(2); // capped

    // Changing the basket is new activity: the count starts again.
    await add(c.t, await variant());
    await idle(c.id, 4);
    await carts.sweep();
    expect(await reminders(c.phone)).toHaveLength(3);

    const report = await api()
      .get(`${API}/admin/abandoned-carts`)
      .set(bearer(owner))
      .expect(200);
    // The report pages oldest-idle first; earlier runs leave baskets behind.
    let row: any;
    for (
      let page = 1;
      !row && page <= (report.body.meta?.totalPages as number);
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
      ).find((r) => r.customer?.id === c.id);
    expect(row).toMatchObject({ items: 3, remindersSent: 1 });
    expect(data(report).last30Days.remindersSent).toBeGreaterThanOrEqual(3);

    // Ordering after a reminder counts as recovered.
    const before = data(report).last30Days.basketsRecovered as number;
    await api()
      .post(`${API}/orders`)
      .set(bearer(c.t))
      .set('Idempotency-Key', randomBytes(12).toString('hex'))
      .send({
        customerName: 'Nadia Karim',
        customerPhone: c.phone,
        address: {
          recipientName: 'Nadia',
          phone: c.phone,
          thanaId,
          line1: 'House 12, Road 5',
        },
        paymentMethod: 'COD',
      })
      .expect(201);
    const after = data(
      await api()
        .get(`${API}/admin/abandoned-carts`)
        .set(bearer(owner))
        .expect(200),
    ).last30Days.basketsRecovered as number;
    expect(after).toBeGreaterThan(before);
  });

  it('never reminds someone who has not agreed to offers', async () => {
    await settings({ 'cartReminder.enabled': true });
    const quiet = await customer(false);
    await add(quiet.t, await variant());
    await idle(quiet.id, 4);
    await carts.sweep();
    expect(await reminders(quiet.phone)).toHaveLength(0);

    // Agreeing and then withdrawing: still nothing.
    const changed = await customer();
    await api()
      .put(`${API}/users/me/marketing`)
      .set(bearer(changed.t))
      .send({ sms: false })
      .expect(200);
    await add(changed.t, await variant());
    await idle(changed.id, 4);
    await carts.sweep();
    expect(await reminders(changed.phone)).toHaveLength(0);

    await api()
      .get(`${API}/admin/abandoned-carts`)
      .set(bearer(quiet.t))
      .expect(403);
  });
});
