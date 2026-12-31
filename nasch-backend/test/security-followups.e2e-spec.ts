import { randomBytes } from 'crypto';
import { TEXTED_CODE_CAP_MESSAGE } from '../src/main/auth/otp.service';
import { SIGN_UP_CODE_MESSAGE } from '../src/main/auth/auth.service';
import { totpCode } from '../src/main/auth/totp';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshEmail,
  freshPhone,
  mailTo,
  ownerToken,
  signIn,
  type E2eContext,
} from './e2e-app';

/**
 * The follow-ups to the security review of 2026-12-29 (docs/SECURITY_REVIEW.md):
 * a per-connection daily cap on texted codes, a lockout that a stranger cannot
 * use against someone else's connection, two-factor recovery codes, and a
 * sign-up that does not say whether a number already has an account.
 */
describe('security follow-ups (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const e164 = (p: string) => `+880${p.slice(1)}`;
  const PASSWORD = 'Sweet-Treats-9';
  const now = () => Math.floor(Date.now() / 1000);

  /** Through the API, so the settings cache sees it. */
  const setting = (values: Record<string, unknown>) =>
    api()
      .patch(`${API}/settings`)
      .set(bearer(owner))
      .send({ values })
      .expect(200);
  const DEFAULTS = {
    'auth.textedCodesPerIpPerDay': 50,
    'auth.verifyPhoneAtSignUp': false,
    'order.phoneCheckScore': 0,
  };

  const register = (body: Record<string, unknown>) =>
    api()
      .post(`${API}/auth/register`)
      .send({ fullName: 'Sadia Islam', password: PASSWORD, ...body });

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
  });
  afterAll(async () => {
    // These are global: never leave them changed for the suites after this one.
    await setting(DEFAULTS);
    await prisma.setting.deleteMany({
      where: { key: { in: Object.keys(DEFAULTS) } },
    });
    await ctx.app.close();
  });

  // ------------------------------------------------- per-connection code cap
  describe('texted codes per connection per day', () => {
    let thanaId: string;
    let variantId: string;

    beforeAll(async () => {
      thanaId = (await prisma.thana.findFirstOrThrow()).id;
      const slug = `cap-${hex(5)}`;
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
          translations: {
            create: [{ locale: 'en', name: `Fixture ${slug}` }],
          },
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

    /** A guest cash order, which scores 5 (enough for `phoneCheckScore: 5`). */
    async function guestOrder(phone: string) {
      const cart = hex(32);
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
          customerName: 'Sadia Islam',
          customerPhone: phone,
          address: {
            recipientName: 'Sadia',
            phone,
            thanaId,
            line1: 'House 7, Road 11',
          },
          paymentMethod: 'COD',
        });
    }

    it('stops texting from a connection that has had its day, at checkout and quietly at sign-in', async () => {
      await setting({ 'order.phoneCheckScore': 5 });
      const first = freshPhone();
      expect((await guestOrder(first)).status).toBe(428);
      // The checkout code now carries the connection it was asked from.
      const row = await prisma.otpChallenge.findFirstOrThrow({
        where: { target: e164(first), purpose: 'CONFIRM_ORDER' },
      });
      expect(row.ip).toBeTruthy();

      // Cap at what this connection has already had today.
      const sentToday = await prisma.otpChallenge.count({
        where: {
          ip: row.ip,
          target: { startsWith: '+' },
          createdAt: { gte: new Date(Date.now() - 86_400_000) },
        },
      });
      await setting({ 'auth.textedCodesPerIpPerDay': sentToday });

      const second = freshPhone();
      const refused = await guestOrder(second);
      expect(refused.status).toBe(429);
      expect(refused.body.message).toBe(TEXTED_CODE_CAP_MESSAGE);
      expect(ctx.sms.sent.some((s) => s.phone === e164(second))).toBe(false);

      // A sign-in code: the same answer as ever, and no text (quiet: a 429
      // only for real accounts would say which numbers have one).
      const customer = freshPhone();
      await register({ phone: customer }).expect(201);
      const quiet = await api()
        .post(`${API}/auth/otp/request`)
        .send({ identifier: customer, purpose: 'LOGIN' });
      expect(quiet.status).toBe(200);
      expect(ctx.sms.sent.some((s) => s.phone === e164(customer))).toBe(false);

      // Raised again, codes flow.
      await setting({ 'auth.textedCodesPerIpPerDay': 50 });
      expect((await guestOrder(second)).status).toBe(428);
      expect(ctx.sms.lastCode(e164(second))).toMatch(/^\d{6}$/);
      await setting({ 'order.phoneCheckScore': 0 });
    });
  });

  // ------------------------------------------------------------------ lockout
  it("locks out the connection that guessed, not the account holder's", async () => {
    const phone = freshPhone();
    await register({ phone }).expect(201);
    const identifier = e164(phone);

    // Ten failures from somewhere else: before, eight locked everyone out.
    await prisma.loginHistory.createMany({
      data: Array.from({ length: 10 }, () => ({
        identifier,
        success: false,
        reason: 'bad credentials',
        ip: '203.0.113.9',
      })),
    });
    expect((await signIn(ctx, phone, PASSWORD)).status).toBe(200);

    // Eight wrong passwords from this connection lock this connection.
    for (let i = 0; i < 8; i++)
      expect((await signIn(ctx, phone, 'Wrong-Password-1')).status).toBe(401);
    expect((await signIn(ctx, phone, PASSWORD)).status).toBe(429);

    // A guesser spread over many connections is still bounded overall.
    const other = freshPhone();
    await register({ phone: other }).expect(201);
    await prisma.loginHistory.createMany({
      data: Array.from({ length: 40 }, (_, i) => ({
        identifier: e164(other),
        success: false,
        reason: 'bad credentials',
        ip: `198.51.100.${i}`,
      })),
    });
    expect((await signIn(ctx, other, PASSWORD)).status).toBe(429);
  });

  // ---------------------------------------------------------- recovery codes
  it('gives two-factor recovery codes that work once and can be replaced', async () => {
    const email = freshEmail();
    const password = 'Staff-Pass-Strong-3';
    const role = await prisma.teamRole.findUniqueOrThrow({
      where: { name: 'Order Manager' },
    });
    await api()
      .post(`${API}/team/invite`)
      .set(bearer(owner))
      .send({ fullName: 'Nadia Karim', email, roleId: role.id })
      .expect(201);
    const invite = /token=([^\s&]+)/.exec(await mailTo(email))?.[1];
    await api()
      .post(`${API}/team/accept-invite`)
      .send({ token: decodeURIComponent(invite!), password })
      .expect(200);
    const token = (await signIn(ctx, email, password)).body.data
      .accessToken as string;

    const begin = await api()
      .post(`${API}/auth/2fa/begin`)
      .set(bearer(token))
      .expect(200);
    const secret = begin.body.data.secret as string;
    const confirm = await api()
      .post(`${API}/auth/2fa/confirm`)
      .set(bearer(token))
      .send({ code: totpCode(secret) })
      .expect(200);
    const codes = confirm.body.data.recoveryCodes as string[];
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    // Only hashes are stored.
    const stored = await prisma.twoFactorRecoveryCode.findMany({
      where: { user: { email } },
    });
    expect(stored).toHaveLength(10);
    expect(JSON.stringify(stored)).not.toContain(codes[0].replace(/-/g, ''));

    // A recovery code signs in once, typed loosely; never twice.
    const loose = codes[0].toLowerCase().replace(/-/g, ' ');
    const withCode = await signIn(ctx, email, password, {
      recoveryCode: loose,
    });
    expect(withCode.status).toBe(200);
    expect(
      (await signIn(ctx, email, password, { recoveryCode: codes[0] })).status,
    ).toBe(401);
    const fresh = withCode.body.data.accessToken as string;
    const status = await api()
      .get(`${API}/auth/2fa`)
      .set(bearer(fresh))
      .expect(200);
    expect(status.body.data).toEqual({ enabled: true, recoveryCodesLeft: 9 });

    // A new set needs the password and a code, and retires the old set.
    await api()
      .post(`${API}/auth/2fa/recovery-codes`)
      .set(bearer(fresh))
      .send({ password: 'Wrong-Password-1', code: codes[1] })
      .expect(400);
    const replaced = await api()
      .post(`${API}/auth/2fa/recovery-codes`)
      .set(bearer(fresh))
      .send({ password, code: totpCode(secret, now() + 30) })
      .expect(200);
    const next = replaced.body.data.recoveryCodes as string[];
    expect(
      (await signIn(ctx, email, password, { recoveryCode: codes[2] })).status,
    ).toBe(401);

    // Phone lost: off with the password and a recovery code; every code goes.
    await api()
      .post(`${API}/auth/2fa/disable`)
      .set(bearer(fresh))
      .send({ password, code: next[0] })
      .expect(200);
    expect(
      await prisma.twoFactorRecoveryCode.count({ where: { user: { email } } }),
    ).toBe(0);
    expect((await signIn(ctx, email, password)).status).toBe(200);
  });

  // ------------------------------------------------------- code-first sign-up
  it('signs up with a texted code, answering a taken number exactly like a new one', async () => {
    const taken = freshPhone();
    await register({ phone: taken }).expect(201);
    await setting({ 'auth.verifyPhoneAtSignUp': true });

    const phone = freshPhone();
    const asked = await register({ phone });
    const takenAsked = await register({ phone: taken });
    expect(asked.status).toBe(428);
    expect(takenAsked.status).toBe(428);
    expect(asked.body.message).toBe(SIGN_UP_CODE_MESSAGE);
    expect(takenAsked.body.message).toBe(asked.body.message);
    expect(await prisma.user.count({ where: { phone: e164(phone) } })).toBe(0);

    // The code is sent in the background, after the answer.
    let code = '';
    for (let i = 0; i < 20 && !code; i++) {
      try {
        code = ctx.sms.lastCode(e164(phone));
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    expect(code).toMatch(/^\d{6}$/);
    expect(ctx.sms.sent.some((s) => s.phone === e164(taken))).toBe(false);

    const wrong = code === '000000' ? '111111' : '000000';
    expect((await register({ phone, phoneCode: wrong })).status).toBe(422);
    // The taken number never got a code, so no code finishes it.
    expect((await register({ phone: taken, phoneCode: code })).status).toBe(
      422,
    );

    const made = await register({ phone, phoneCode: code });
    expect(made.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({
      where: { phone: e164(phone) },
    });
    expect(user.phoneVerifiedAt).not.toBeNull();
    await setting({ 'auth.verifyPhoneAtSignUp': false });
  });
});
