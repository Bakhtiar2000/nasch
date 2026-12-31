import { randomBytes } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { ReferralService } from '../src/main/referral/referral.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('referral programme (e2e, M-73 / D-105)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let referrals: ReferralService;
  let owner: string;
  let thanaId: string;
  const api = () => ctx.http();
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const key = () => randomBytes(12).toString('hex');
  const DAY = 86_400_000;

  const settings = (values: Record<string, number | boolean>) =>
    api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({ values })
      .expect(200);

  const register = async () => {
    const phone = freshPhone();
    const res = await api()
      .post(`${API}/auth/register`)
      .send({ fullName: 'Rina Akter', phone, password: 'Sweet-Treats-9' })
      .expect(201);
    return { token: data(res).accessToken as string, phone };
  };

  let variantId: string;
  const basket = async () => {
    const tok = randomBytes(32).toString('hex');
    await api()
      .post(`${API}/cart/items`)
      .set('x-cart-token', tok)
      .send({ variantId, quantity: 1 })
      .expect(201);
    return tok;
  };

  const order = async (phone: string, couponCode: string, auth?: string) =>
    api()
      .post(`${API}/orders`)
      .set('x-cart-token', await basket())
      .set('Idempotency-Key', key())
      .set(auth ? bearer(auth) : {})
      .send({
        customerName: 'Mitu Sarkar',
        customerPhone: phone,
        address: {
          recipientName: 'Mitu',
          phone,
          thanaId,
          line1: `House ${randomBytes(2).toString('hex')}, Road 7`,
        },
        paymentMethod: 'COD',
        couponCode,
      });

  const placed = async (phone: string, couponCode: string) => {
    const res = await order(phone, couponCode);
    expect(res.status).toBe(201);
    return res.body.data;
  };

  /** As if the courier delivered it `daysAgo` days ago. */
  const delivered = async (orderNumber: string, daysAgo: number) => {
    const o = await prisma.order.update({
      where: { orderNumber },
      data: { status: 'DELIVERED' },
    });
    await prisma.orderEvent.create({
      data: {
        orderId: o.id,
        type: 'STATUS_CHANGED',
        fromStatus: 'OUT_FOR_DELIVERY',
        toStatus: 'DELIVERED',
        actorType: 'SYSTEM',
        createdAt: new Date(Date.now() - daysAgo * DAY),
      },
    });
    return o.id;
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    referrals = ctx.app.get(ReferralService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const cat = await prisma.category.findFirstOrThrow({
      where: { slug: 'chocolates' },
    });
    const type = await prisma.productType.findFirstOrThrow({
      where: { name: 'Chocolate' },
    });
    const slug = `ref-${randomBytes(5).toString('hex')}`;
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
            price: 1000,
            stockQuantity: 500,
            isDefault: true,
          },
        },
      },
      include: { variants: true },
    });
    variantId = p.variants[0].id;
    await settings({
      'referral.enabled': true,
      'referral.refereePercent': 10,
      'referral.refereeMaxDiscount': 300,
      'referral.rewardAmount': 200,
      'referral.rewardMinSubtotal': 1000,
      'referral.rewardsPerMonth': 5,
    });
  });

  afterAll(async () => {
    await settings({
      'referral.enabled': false,
      'referral.rewardsPerMonth': 5,
    });
    await ctx.app.close();
  });

  it('gives a customer one code that friends, not they, use on a first order', async () => {
    const a = await register();
    await api().get(`${API}/users/me/referral`).expect(401);
    const before = data(
      await api()
        .get(`${API}/users/me/referral`)
        .set(bearer(a.token))
        .expect(200),
    );
    expect(before).toMatchObject({ enabled: true, code: null, percent: 10 });

    const joined = data(
      await api()
        .post(`${API}/users/me/referral`)
        .set(bearer(a.token))
        .expect(200),
    );
    expect(joined.code).toMatch(/^REF-[A-Z2-9]{6}$/);
    expect(joined.link).toContain(`?ref=${joined.code}`);
    const again = data(
      await api()
        .post(`${API}/users/me/referral`)
        .set(bearer(a.token))
        .expect(200),
    );
    expect(again.code).toBe(joined.code);

    // Not in the console's coupon list, and not editable there.
    const listed = data(
      await api().get(`${API}/admin/coupons`).set(bearer(owner)).expect(200),
    );
    expect(listed.some((c: { code: string }) => c.code === joined.code)).toBe(
      false,
    );

    // The owner, signed in or by phone, cannot use it.
    expect((await order(a.phone, joined.code, a.token)).status).toBe(422);
    const ownByPhone = await order(a.phone, joined.code);
    expect(ownByPhone.status).toBe(422);
    expect(ownByPhone.body.message).toMatch(/your own referral code/);

    // A friend's first order: 10 % of ৳1000.
    const friend = freshPhone();
    const first = await placed(friend, joined.code);
    expect(first.discountTotal).toBe('100');
    // Their second is not a first order.
    const second = await order(friend, joined.code);
    expect(second.status).toBe(422);
    expect(second.body.message).toMatch(/first order/);

    // Delivered yesterday: still inside the hold.
    const orderId = await delivered(first.orderNumber, 1);
    // (Counts are at least: earlier runs may leave orders to settle.)
    await referrals.sweep();
    expect(await prisma.referralReward.count({ where: { orderId } })).toBe(0);
    const pending = data(
      await api()
        .get(`${API}/users/me/referral`)
        .set(bearer(a.token))
        .expect(200),
    );
    expect(pending.pending).toBe(1);

    // Three days on, it has been kept for four: rewarded once, and told.
    // (Order events are append-only, so the clock moves instead.)
    const later = new Date(Date.now() + 3 * DAY);
    expect(await referrals.sweep(later)).toBeGreaterThanOrEqual(1);
    expect(await referrals.sweep(later)).toBe(0);
    const reward = await prisma.referralReward.findUniqueOrThrow({
      where: { orderId },
      include: { coupon: true },
    });
    expect(reward.outcome).toBe('REWARDED');
    expect(reward.coupon).toMatchObject({
      type: 'FIXED',
      usageLimit: 1,
      perCustomerLimit: 1,
    });
    expect(reward.coupon!.code).toMatch(/^RW-/);
    expect(reward.coupon!.value.toString()).toBe('200');
    expect(reward.coupon!.minSubtotal!.toString()).toBe('1000');
    expect(reward.coupon!.endsAt!.getTime()).toBeGreaterThan(
      later.getTime() + 89 * DAY,
    );
    const sms = await prisma.notification.findUniqueOrThrow({
      where: { dedupeKey: `referral:${orderId}` },
    });
    expect(sms).toMatchObject({
      channel: 'SMS',
      recipient: a.phone.replace(/^0/, '+880'),
      template: 'REFERRAL_REWARD',
    });

    const after = data(
      await api()
        .get(`${API}/users/me/referral`)
        .set(bearer(a.token))
        .expect(200),
    );
    expect(after.pending).toBe(0);
    expect(after.rewards).toHaveLength(1);
    expect(after.rewards[0]).toMatchObject({
      code: reward.coupon!.code,
      state: 'READY',
    });
  });

  it('pays one reward per referred customer and caps a month', async () => {
    const a = await register();
    const b = await register();
    const codeA = data(
      await api()
        .post(`${API}/users/me/referral`)
        .set(bearer(a.token))
        .expect(200),
    ).code;
    const codeB = data(
      await api()
        .post(`${API}/users/me/referral`)
        .set(bearer(b.token))
        .expect(200),
    ).code;

    // A friend's first order with A's code earns A a reward.
    const friend = freshPhone();
    const one = await placed(friend, codeA);
    const viaA = await delivered(one.orderNumber, 5);
    await referrals.sweep();
    const paid = await prisma.referralReward.findUniqueOrThrow({
      where: { orderId: viaA },
    });
    expect(paid.outcome).toBe('REWARDED');
    // Two "first" orders placed at once can each carry a code; the second
    // referral of the same customer earns nothing.
    const other = await placed(freshPhone(), codeB);
    await prisma.order.update({
      where: { orderNumber: other.orderNumber },
      data: {
        customerPhone: (
          await prisma.order.findUniqueOrThrow({ where: { id: viaA } })
        ).customerPhone,
      },
    });
    const viaB = await delivered(other.orderNumber, 5);
    await referrals.sweep();
    expect(
      (
        await prisma.referralReward.findUniqueOrThrow({
          where: { orderId: viaB },
        })
      ).outcome,
    ).toBe('ALREADY_REFERRED');

    // A month's cap of one: A's next referral is recorded, not paid.
    await settings({ 'referral.rewardsPerMonth': 1 });
    const next = await placed(freshPhone(), codeA);
    const viaNext = await delivered(next.orderNumber, 5);
    expect(await referrals.sweep()).toBe(0);
    const capped = await prisma.referralReward.findUniqueOrThrow({
      where: { orderId: viaNext },
    });
    expect(capped).toMatchObject({
      outcome: 'CAP_REACHED',
      couponId: null,
      amount: null,
    });
    await settings({ 'referral.rewardsPerMonth': 5 });
  });

  it('refuses codes while the programme is off', async () => {
    const a = await register();
    const code = data(
      await api()
        .post(`${API}/users/me/referral`)
        .set(bearer(a.token))
        .expect(200),
    ).code;
    await settings({ 'referral.enabled': false });
    const res = await order(freshPhone(), code);
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/not available/);
    await api()
      .post(`${API}/users/me/referral`)
      .set(bearer(a.token))
      .expect(409);
    await settings({ 'referral.enabled': true });
  });
});
