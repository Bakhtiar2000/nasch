import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  cookieOf,
  createE2eApp,
  freshEmail,
  freshPhone,
  signIn,
  type E2eContext,
  type Envelope,
} from './e2e-app';

describe('authentication (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  const password = 'Sweet-Treats-9';

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
  });
  afterAll(() => ctx.app.close());

  const register = (phone = freshPhone(), extra: object = {}) =>
    ctx
      .http()
      .post(`${API}/auth/register`)
      .send({ fullName: 'Ayesha Rahman', phone, password, ...extra });

  it('registers with a phone, normalising it, and never returns secrets', async () => {
    const res = await register(
      '01712-345678'.replace('345678', String(Date.now()).slice(-6)),
    );
    expect(res.status).toBe(201);
    const body = res.body as Envelope;
    expect(body.data.user.phone).toMatch(/^\+8801712\d{6}$/);
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|totpSecret/);
    expect(res.headers['set-cookie'][0]).toMatch(
      /nasch_rt=.*HttpOnly.*SameSite=Lax/,
    );
  });

  it('refuses a duplicate phone with 409', async () => {
    const phone = freshPhone();
    await register(phone).expect(201);
    await register(phone).expect(409);
  });

  it('refuses a weak password and unknown fields', async () => {
    await register(freshPhone(), { password: 'password' }).expect(400);
    await register(freshPhone(), { role: 'OWNER' }).expect(400);
  });

  it('signs in by phone or email and answers a wrong password and an unknown account identically', async () => {
    const phone = freshPhone();
    const email = freshEmail();
    await register(phone, { email }).expect(201);
    expect((await signIn(ctx, phone, password)).status).toBe(200);
    expect((await signIn(ctx, email.toUpperCase(), password)).status).toBe(200);
    const wrong = await signIn(ctx, phone, 'Not-The-Password-1');
    const unknown = await signIn(ctx, freshPhone(), 'Not-The-Password-1');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('locks an identifier out after repeated failures', async () => {
    const phone = freshPhone();
    await register(phone).expect(201);
    for (let i = 0; i < 8; i++) await signIn(ctx, phone, 'Wrong-Password-1');
    const res = await signIn(ctx, phone, password);
    expect(res.status).toBe(429);
  });

  it('rotates the refresh session; a racing tab gets an access token only; a late replay is theft', async () => {
    const phone = freshPhone();
    const login = await register(phone);
    const first = cookieOf(login);

    const rotated = await ctx
      .http()
      .post(`${API}/auth/refresh`)
      .set('Cookie', first);
    expect(rotated.status).toBe(200);
    const second = cookieOf(rotated);
    expect(second).not.toBe(first);

    const racing = await ctx
      .http()
      .post(`${API}/auth/refresh`)
      .set('Cookie', first);
    expect(racing.status).toBe(200);
    expect(racing.headers['set-cookie']).toBeUndefined();

    // Age the retirement beyond the grace window: now the old token is a stolen copy.
    await prisma.refreshSession.updateMany({
      where: {
        revokedAt: { not: null },
        replacedAt: { not: null },
        user: { phone: `+88${phone}` },
      },
      data: { replacedAt: new Date(Date.now() - 120_000) },
    });
    const theft = await ctx
      .http()
      .post(`${API}/auth/refresh`)
      .set('Cookie', first);
    expect(theft.status).toBe(401);
    // Every session of the account is revoked, including the legitimate new one.
    expect(
      (await ctx.http().post(`${API}/auth/refresh`).set('Cookie', second))
        .status,
    ).toBe(401);
  });

  it('refuses a refresh that comes from a foreign origin', async () => {
    const login = await register();
    const res = await ctx
      .http()
      .post(`${API}/auth/refresh`)
      .set('Cookie', cookieOf(login))
      .set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
  });

  it('logout revokes the session; logout-all revokes every device', async () => {
    const phone = freshPhone();
    const a = await register(phone);
    const b = await signIn(ctx, phone, password);
    await ctx
      .http()
      .post(`${API}/auth/logout`)
      .set('Cookie', cookieOf(a))
      .expect(200);
    expect(
      (await ctx.http().post(`${API}/auth/refresh`).set('Cookie', cookieOf(a)))
        .status,
    ).toBe(401);
    await ctx
      .http()
      .post(`${API}/auth/logout-all`)
      .set(bearer(b.body.data.accessToken))
      .expect(200);
    expect(
      (await ctx.http().post(`${API}/auth/refresh`).set('Cookie', cookieOf(b)))
        .status,
    ).toBe(401);
  });

  it('signs in with a one-time code, once, and does not reveal unknown accounts', async () => {
    const phone = freshPhone();
    await register(phone).expect(201);
    const e164 = `+88${phone}`;

    await ctx
      .http()
      .post(`${API}/auth/otp/request`)
      .send({ identifier: phone, purpose: 'LOGIN' })
      .expect(200);
    const code = ctx.sms.lastCode(e164);
    const wrong = await ctx
      .http()
      .post(`${API}/auth/otp/verify`)
      .send({
        identifier: phone,
        purpose: 'LOGIN',
        code: code === '000000' ? '111111' : '000000',
      });
    expect(wrong.status).toBe(401);
    const ok = await ctx
      .http()
      .post(`${API}/auth/otp/verify`)
      .send({ identifier: phone, purpose: 'LOGIN', code });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.phoneVerified).toBe(true);
    // A spent code never works twice.
    expect(
      (
        await ctx
          .http()
          .post(`${API}/auth/otp/verify`)
          .send({ identifier: phone, purpose: 'LOGIN', code })
      ).status,
    ).toBe(401);

    const unknown = freshPhone();
    const before = ctx.sms.sent.length;
    const res = await ctx
      .http()
      .post(`${API}/auth/otp/request`)
      .send({ identifier: unknown, purpose: 'LOGIN' });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe(
      'If the account exists, a code has been sent',
    );
    expect(ctx.sms.sent.length).toBe(before);
  });

  it('limits how many codes one number can request', async () => {
    const phone = freshPhone();
    await register(phone).expect(201);
    await ctx
      .http()
      .post(`${API}/auth/otp/request`)
      .send({ identifier: phone, purpose: 'LOGIN' })
      .expect(200);
    // Within the resend cooldown no second code is sent, but the answer is the
    // one an unknown number gets: a 429 here would say "this account exists".
    const sent = ctx.sms.sent.length;
    const again = await ctx
      .http()
      .post(`${API}/auth/otp/request`)
      .send({ identifier: phone, purpose: 'LOGIN' });
    const unknown = await ctx
      .http()
      .post(`${API}/auth/otp/request`)
      .send({ identifier: freshPhone(), purpose: 'LOGIN' });
    expect(again.status).toBe(200);
    expect(again.body).toEqual(unknown.body);
    expect(ctx.sms.sent.length).toBe(sent);
  });

  it('forgot-password within the cooldown answers like an unknown account', async () => {
    const phone = freshPhone();
    await register(phone).expect(201);
    const ask = (identifier: string) =>
      ctx.http().post(`${API}/auth/forgot-password`).send({ identifier });
    expect((await ask(phone)).status).toBe(200);
    const sent = ctx.sms.sent.length;
    const again = await ask(phone);
    const unknown = await ask(freshPhone());
    expect(again.status).toBe(200);
    expect(again.body).toEqual(unknown.body);
    expect(ctx.sms.sent.length).toBe(sent);
  });

  it('resets a password by code and signs every session out', async () => {
    const phone = freshPhone();
    const login = await register(phone);
    await ctx
      .http()
      .post(`${API}/auth/forgot-password`)
      .send({ identifier: phone })
      .expect(200);
    const code = ctx.sms.lastCode(`+88${phone}`);
    await ctx
      .http()
      .post(`${API}/auth/reset-password`)
      .send({ identifier: phone, code, newPassword: 'Brand-New-Pass-7' })
      .expect(200);
    expect((await signIn(ctx, phone, password)).status).toBe(401);
    expect((await signIn(ctx, phone, 'Brand-New-Pass-7')).status).toBe(200);
    expect(
      (
        await ctx
          .http()
          .post(`${API}/auth/refresh`)
          .set('Cookie', cookieOf(login))
      ).status,
    ).toBe(401);
  });

  it('forgot-password answers the same for an unknown account', async () => {
    const res = await ctx
      .http()
      .post(`${API}/auth/forgot-password`)
      .send({ identifier: freshPhone() });
    expect(res.status).toBe(200);
  });

  it('throttles sign-in attempts per address when throttling is on', async () => {
    process.env.THROTTLE_DISABLED = 'false';
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 14; i++)
        statuses.push(
          (await signIn(ctx, freshPhone(), 'Whatever-1234')).status,
        );
      expect(statuses).toContain(429);
      expect(statuses.slice(0, 5)).not.toContain(429);
    } finally {
      process.env.THROTTLE_DISABLED = 'true';
    }
  });

  it('rejects a bad, missing or forged access token with 401', async () => {
    await ctx.http().get(`${API}/users/me`).expect(401);
    await ctx
      .http()
      .get(`${API}/users/me`)
      .set(bearer('not.a.token'))
      .expect(401);
  });
});
