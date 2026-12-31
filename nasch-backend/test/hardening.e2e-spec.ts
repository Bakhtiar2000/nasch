import { totpCode } from '../src/main/auth/totp';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  OWNER,
  bearer,
  cookieOf,
  createE2eApp,
  freshEmail,
  freshPhone,
  mailTo,
  ownerToken,
  signIn,
  type E2eContext,
} from './e2e-app';

/**
 * The fixes from the security review of 2026-12-29 (docs/SECURITY_REVIEW.md):
 * staff two-factor enforced, revoked sessions refuse their access tokens,
 * refresh tokens are not access tokens, and personal-data exports need the
 * export right and are audited.
 */
describe('security hardening (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  const password = 'Staff-Pass-Strong-3';
  const REQUIRE = 'auth.requireStaffTwoFactor';
  const now = () => Math.floor(Date.now() / 1000);
  /** `iat` counts whole seconds: a token must be from an earlier second than the revocation. */
  const nextSecond = () => new Promise((r) => setTimeout(r, 1100));

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
  });
  afterAll(async () => {
    // The requirement is global: never leave it on for the suites after this one.
    await prisma.setting.deleteMany({ where: { key: REQUIRE } });
    await ctx.app.close();
  });

  const roleId = async (name: string) =>
    (await prisma.teamRole.findUniqueOrThrow({ where: { name } })).id;

  async function onboard(role: string) {
    const email = freshEmail();
    await ctx
      .http()
      .post(`${API}/team/invite`)
      .set(bearer(owner))
      .send({ fullName: 'Nadia Karim', email, roleId: await roleId(role) })
      .expect(201);
    const token = /token=([^\s&]+)/.exec(await mailTo(email))?.[1];
    await ctx
      .http()
      .post(`${API}/team/accept-invite`)
      .send({ token: decodeURIComponent(token!), password })
      .expect(200);
    const login = await signIn(ctx, email, password);
    expect(login.status).toBe(200);
    return { email, token: login.body.data.accessToken as string };
  }

  async function enrol(token: string) {
    const begin = await ctx
      .http()
      .post(`${API}/auth/2fa/begin`)
      .set(bearer(token))
      .expect(200);
    const secret = begin.body.data.secret as string;
    await ctx
      .http()
      .post(`${API}/auth/2fa/confirm`)
      .set(bearer(token))
      .send({ code: totpCode(secret) })
      .expect(200);
    return secret;
  }

  const saveRequire = (token: string, value: boolean) =>
    ctx
      .http()
      .patch(`${API}/settings`)
      .set(bearer(token))
      .send({ values: { [REQUIRE]: value } });

  const orders = (token: string) =>
    ctx.http().get(`${API}/admin/orders`).set(bearer(token));

  it('enforces "require two-factor for the team", the owner included', async () => {
    const admin = await onboard('Super Admin');
    const staff = await onboard('Order Manager');

    // Off: the setting changes nothing yet.
    await orders(staff.token).expect(200);

    // Nobody requires it without having it: the next request would lock them out.
    const early = await saveRequire(admin.token, true);
    expect(early.status).toBe(409);
    await enrol(admin.token);
    await saveRequire(admin.token, true).expect(200);

    try {
      // Console routes refuse an account without two-factor, the owner's too.
      const refused = await orders(staff.token).expect(403);
      expect(refused.body.errorDetails).toEqual({
        code: 'TWO_FACTOR_REQUIRED',
      });
      await orders(owner).expect(403);
      await orders(admin.token).expect(200);

      // Account routes still work, so the member can turn it on and carry on.
      await ctx
        .http()
        .get(`${API}/auth/sessions`)
        .set(bearer(staff.token))
        .expect(200);
      const staffSecret = await enrol(staff.token);
      await orders(staff.token).expect(200);

      // While required, switching it off (a lost phone) shuts the console
      // until a new authenticator is set up.
      await ctx
        .http()
        .post(`${API}/auth/2fa/disable`)
        .set(bearer(staff.token))
        .send({ password, code: totpCode(staffSecret, now() + 30) })
        .expect(200);
      await orders(staff.token).expect(403);
      await enrol(staff.token);
      await orders(staff.token).expect(200);
    } finally {
      await saveRequire(admin.token, false).expect(200);
    }
    await orders(owner).expect(200);
  });

  it('refuses access tokens issued before "sign out everywhere"', async () => {
    const phone = freshPhone();
    const reg = await ctx
      .http()
      .post(`${API}/auth/register`)
      .send({ fullName: 'Tania Islam', phone, password: 'Sweet-Treats-9' })
      .expect(201);
    const access = reg.body.data.accessToken as string;
    const sessions = () =>
      ctx.http().get(`${API}/auth/sessions`).set(bearer(access));
    await sessions().expect(200);

    await nextSecond();
    await ctx
      .http()
      .post(`${API}/auth/logout-all`)
      .set(bearer(access))
      .expect(200);
    // Before: the token kept working for the rest of its 15 minutes.
    await sessions().expect(401);
    // A fresh sign-in is unaffected.
    const again = await signIn(ctx, phone, 'Sweet-Treats-9');
    await ctx
      .http()
      .get(`${API}/auth/sessions`)
      .set(bearer(again.body.data.accessToken))
      .expect(200);
  });

  it('changing the password keeps this browser, through one refresh', async () => {
    const phone = freshPhone();
    const reg = await ctx
      .http()
      .post(`${API}/auth/register`)
      .send({ fullName: 'Imran Hossain', phone, password: 'Sweet-Treats-9' })
      .expect(201);
    const access = reg.body.data.accessToken as string;
    await nextSecond();
    await ctx
      .http()
      .post(`${API}/auth/change-password`)
      .set(bearer(access))
      .set('Cookie', cookieOf(reg))
      .send({ password: 'Sweet-Treats-9', newPassword: 'Cocoa-Nibs-Rule-4' })
      .expect(200);
    await ctx
      .http()
      .get(`${API}/auth/sessions`)
      .set(bearer(access))
      .expect(401);
    // The kept session refreshes, and its new token works.
    const refreshed = await ctx
      .http()
      .post(`${API}/auth/refresh`)
      .set('Cookie', cookieOf(reg))
      .expect(200);
    await ctx
      .http()
      .get(`${API}/auth/sessions`)
      .set(bearer(refreshed.body.data.accessToken))
      .expect(200);
  });

  it('lets a team manager reset a lost authenticator, within the usual rules', async () => {
    const member = await onboard('Order Manager');
    await enrol(member.token);
    const reset = (as: string, id: string) =>
      ctx
        .http()
        .post(`${API}/team/members/${id}/reset-two-factor`)
        .set(bearer(as));
    const memberId = (
      await prisma.user.findUniqueOrThrow({ where: { email: member.email } })
    ).id;
    const ownerId = (
      await prisma.user.findFirstOrThrow({ where: { role: 'OWNER' } })
    ).id;

    // Not the owner's (a runbook step), and nobody resets their own.
    await reset(owner, ownerId).expect(403);
    const admin = await onboard('Super Admin');
    const adminId = (
      await prisma.user.findUniqueOrThrow({ where: { email: admin.email } })
    ).id;
    await reset(admin.token, adminId).expect(403);

    await nextSecond();
    const done = await reset(owner, memberId).expect(200);
    expect(done.body.data.totpEnabledAt).toBeNull();
    // Signed out everywhere, at once; signs in again with the password alone.
    await orders(member.token).expect(401);
    expect((await signIn(ctx, member.email, password)).status).toBe(200);
    // Nothing left to reset.
    await reset(owner, memberId).expect(409);
  });

  it('never accepts a refresh token as an access token', async () => {
    const reg = await ctx
      .http()
      .post(`${API}/auth/register`)
      .send({
        fullName: 'Sumi Akter',
        phone: freshPhone(),
        password: 'Sweet-Treats-9',
      })
      .expect(201);
    const refresh = cookieOf(reg).split('=')[1];
    await ctx
      .http()
      .get(`${API}/auth/sessions`)
      .set(bearer(refresh))
      .expect(401);
  });

  it('order export needs the export right and every export is audited', async () => {
    const staff = await onboard('Order Manager'); // orders.view, no customers.export
    const range = { from: '2026-12-01', to: '2026-12-29' };
    await ctx
      .http()
      .get(`${API}/admin/orders/export`)
      .query(range)
      .set(bearer(staff.token))
      .expect(403);

    const ownerId = (await signIn(ctx, OWNER.identifier, OWNER.password)).body
      .data.user.id as string;
    const since = new Date();
    await ctx
      .http()
      .get(`${API}/admin/orders/export`)
      .query(range)
      .set(bearer(owner))
      .expect(200);
    await ctx
      .http()
      .get(`${API}/admin/customers/export`)
      .set(bearer(owner))
      .expect(200);
    await ctx
      .http()
      .get(`${API}/admin/newsletter/export`)
      .set(bearer(owner))
      .expect(200);
    const rows = await prisma.auditLog.findMany({
      where: { userId: ownerId, action: 'READ', createdAt: { gte: since } },
    });
    expect(rows.map((r) => r.entityType).sort()).toEqual([
      'Customer',
      'Order',
      'Subscriber',
    ]);
    for (const r of rows) {
      expect(r.summary).toMatch(/^Exported \d+ /);
      expect(r.route).toMatch(
        /^GET \/api\/v1\/admin\/(orders|customers|newsletter)\/export$/,
      );
      expect(r.ipAddress).toBeTruthy();
    }
  });
});
