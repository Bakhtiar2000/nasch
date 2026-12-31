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

/** M-64 (D-96): risky cash orders confirm their phone with a texted code. */
describe('checkout phone check (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let variantId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const data = (res: { body: { data: unknown } }) => res.body.data as any;
  const e164 = (p: string) => `+880${p.slice(1)}`;

  const setting = (values: Record<string, unknown>) =>
    api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({ values })
      .expect(200);

  /** A cash order; a guest basket unless `auth` is given. */
  const order = async (o: {
    phone: string;
    key: string;
    code?: string;
    auth?: string;
    cart?: string;
    name?: string;
  }) => {
    const auth = o.auth ? bearer(o.auth) : {};
    const cart = o.cart ?? hex(32);
    const basket = await api()
      .get(`${API}/cart`)
      .set(auth)
      .set(o.auth ? {} : { 'x-cart-token': cart });
    if (!data(basket)?.lines?.length)
      await api()
        .post(`${API}/cart/items`)
        .set(auth)
        .set(o.auth ? {} : { 'x-cart-token': cart })
        .send({ variantId, quantity: 1 })
        .expect(201);
    return api()
      .post(`${API}/orders`)
      .set(auth)
      .set(o.auth ? {} : { 'x-cart-token': cart })
      .set('Idempotency-Key', o.key)
      .send({
        customerName: o.name ?? 'Sadia Islam',
        customerPhone: o.phone,
        address: {
          recipientName: 'Sadia',
          phone: o.phone,
          thanaId,
          line1: 'House 7, Road 11',
        },
        paymentMethod: 'COD',
        ...(o.code ? { phoneCode: o.code } : {}),
      });
  };

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const slug = `otp-${hex(5)}`;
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
    await setting({ 'order.phoneCheckScore': 0 });
    await ctx.app.close();
  });

  it('asks for nothing while the setting is 0', async () => {
    await setting({ 'order.phoneCheckScore': 0 });
    const phone = freshPhone();
    expect((await order({ phone, key: hex(12) })).status).toBe(201);
    expect(ctx.sms.sent.filter((s) => s.phone === e164(phone))).toHaveLength(0);
  });

  it('texts a code to a risky order, refuses a wrong one, places with the right one', async () => {
    // A guest checkout alone scores 5.
    await setting({ 'order.phoneCheckScore': 5 });
    const phone = freshPhone();
    const cart = hex(32);
    const key = hex(12);
    const first = await order({ phone, key, cart });
    expect(first.status).toBe(428);
    expect(first.body.message).toMatch(/code we just texted/i);
    const code = ctx.sms.lastCode(e164(phone));
    expect(
      await prisma.order.count({ where: { customerPhone: e164(phone) } }),
    ).toBe(0); // nothing placed, no stock claimed

    const wrong = code === '000000' ? '111111' : '000000';
    expect((await order({ phone, key, cart, code: wrong })).status).toBe(422);
    const ok = await order({ phone, key, cart, code });
    expect(ok.status).toBe(201);
    const saved = await prisma.order.findFirstOrThrow({
      where: { customerPhone: e164(phone) },
    });
    expect(JSON.stringify(saved.riskReasons)).toMatch(
      /confirmed with a texted code/,
    );
    // A spent code does not place a second order.
    expect((await order({ phone, key: hex(12), code })).status).toBe(422);
  });

  it('does not ask a signed-in customer ordering to their own verified number', async () => {
    // A made-up name scores 15 for anyone, signed in or not.
    await setting({ 'order.phoneCheckScore': 10 });
    const account = async () => {
      const phone = freshPhone();
      const reg = await api()
        .post(`${API}/auth/register`)
        .send({ fullName: 'Sadia Islam', phone, password: 'Sweet-Treats-9' })
        .expect(201);
      return {
        phone,
        token: data(reg).accessToken as string,
        id: data(reg).user.id as string,
      };
    };
    const unverified = await account();
    expect(
      (
        await order({
          phone: unverified.phone,
          key: hex(12),
          auth: unverified.token,
          name: 'Test Test',
        })
      ).status,
    ).toBe(428);

    const verified = await account();
    await prisma.user.update({
      where: { id: verified.id },
      data: { phoneVerifiedAt: new Date() },
    });
    const before = ctx.sms.sent.length;
    expect(
      (
        await order({
          phone: verified.phone,
          key: hex(12),
          auth: verified.token,
          name: 'Test Test',
        })
      ).status,
    ).toBe(201);
    expect(ctx.sms.sent.length).toBe(before);
  });
});
