import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshEmail,
  mailTo,
  ownerToken,
  signIn,
  type E2eContext,
} from './e2e-app';
import { totpCode } from '../src/main/auth/totp';

describe('team, roles and permissions (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  const password = 'Staff-Pass-Strong-3';

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
  });
  afterAll(() => ctx.app.close());

  const roleId = async (name: string) =>
    (await prisma.teamRole.findUniqueOrThrow({ where: { name } })).id;

  /** Invite → read the mailed link → accept → sign in. Returns the staff token and id. */
  async function onboard(role: string, as = owner) {
    const email = freshEmail();
    const invite = await ctx
      .http()
      .post(`${API}/team/invite`)
      .set(bearer(as))
      .send({ fullName: 'Rafi Ahmed', email, roleId: await roleId(role) });
    expect(invite.status).toBe(201);
    const mail = await mailTo(email);
    const token = /token=([^\s&]+)/.exec(mail)?.[1];
    expect(token).toBeTruthy();
    await ctx
      .http()
      .post(`${API}/team/accept-invite`)
      .send({ token: decodeURIComponent(token!), password })
      .expect(200);
    const login = await signIn(ctx, email, password);
    expect(login.status).toBe(200);
    return {
      email,
      token: login.body.data.accessToken as string,
      id: login.body.data.user.id as string,
    };
  }

  it('lets the owner invite a member who chooses their own password, once', async () => {
    const email = freshEmail();
    await ctx
      .http()
      .post(`${API}/team/invite`)
      .set(bearer(owner))
      .send({
        fullName: 'Nila Das',
        email,
        roleId: await roleId('Order Manager'),
      })
      .expect(201);
    // Cannot sign in before accepting.
    expect((await signIn(ctx, email, password)).status).toBe(401);
    const link = /token=([^\s&]+)/.exec(await mailTo(email))![1];
    await ctx
      .http()
      .post(`${API}/team/accept-invite`)
      .send({ token: decodeURIComponent(link), password })
      .expect(200);
    // The invitation is spent.
    await ctx
      .http()
      .post(`${API}/team/accept-invite`)
      .send({ token: decodeURIComponent(link), password })
      .expect(400);
    expect((await signIn(ctx, email, password)).status).toBe(200);
  });

  it('refuses an invalid invitation token', async () => {
    await ctx
      .http()
      .post(`${API}/team/accept-invite`)
      .send({ token: 'x'.repeat(43), password })
      .expect(400);
  });

  it('gives a member exactly their role: Order Manager can read orders area but not manage the team', async () => {
    const { token } = await onboard('Order Manager');
    const me = await ctx.http().get(`${API}/users/me`).set(bearer(token));
    expect(me.body.data.permissions).toEqual(
      expect.arrayContaining(['orders.view', 'orders.manage']),
    );
    expect(me.body.data.permissions).not.toContain('staff.manage');
    await ctx.http().get(`${API}/team/members`).set(bearer(token)).expect(403);
    await ctx.http().get(`${API}/audit-logs`).set(bearer(token)).expect(403);
    await ctx
      .http()
      .patch(`${API}/settings`)
      .set(bearer(token))
      .send({ values: { 'store.name': 'X' } })
      .expect(403);
  });

  it('applies a role change on the very next request (permissions come from the database)', async () => {
    const { token, id } = await onboard('Order Manager');
    await ctx.http().get(`${API}/audit-logs`).set(bearer(token)).expect(403);
    await prisma.user.update({
      where: { id },
      data: { teamRoleId: await roleId('Finance Manager') },
    });
    await ctx.http().get(`${API}/audit-logs`).set(bearer(token)).expect(200);
  });

  it('stops a deactivated member immediately, token or not', async () => {
    const { token, id } = await onboard('Order Manager');
    await ctx
      .http()
      .patch(`${API}/team/members/${id}`)
      .set(bearer(owner))
      .send({ status: 'INACTIVE' })
      .expect(200);
    await ctx.http().get(`${API}/users/me`).set(bearer(token)).expect(403);
  });

  describe('no escalation', () => {
    it('a team manager cannot grant what they do not hold', async () => {
      const lead = await prisma.teamRole.create({
        data: {
          name: `Team lead ${Date.now()}`,
          permissions: ['staff.manage'],
        },
      });
      const { token } = await onboard(lead.name);
      const res = await ctx
        .http()
        .post(`${API}/team/roles`)
        .set(bearer(token))
        .send({
          name: `Sneaky ${Date.now()}`,
          permissions: ['payments.view', 'orders.view', 'payments.refund'],
        });
      expect(res.status).toBe(403);
      // Nor invite someone into a role that holds more than they do.
      const invite = await ctx
        .http()
        .post(`${API}/team/invite`)
        .set(bearer(token))
        .send({
          fullName: 'Eve',
          email: freshEmail(),
          roleId: await roleId('Super Admin'),
        });
      expect(invite.status).toBe(403);
    });

    it('nobody changes their own role or status; nobody touches the owner', async () => {
      const lead = await prisma.teamRole.create({
        data: { name: `Lead2 ${Date.now()}`, permissions: ['staff.manage'] },
      });
      const { token, id } = await onboard(lead.name);
      await ctx
        .http()
        .patch(`${API}/team/members/${id}`)
        .set(bearer(token))
        .send({ status: 'INACTIVE' })
        .expect(403);
      const ownerRow = await prisma.user.findFirstOrThrow({
        where: { role: 'OWNER' },
      });
      await ctx
        .http()
        .patch(`${API}/team/members/${ownerRow.id}`)
        .set(bearer(token))
        .send({ status: 'INACTIVE' })
        .expect(403);
    });

    it('refuses a role whose permissions need ones it lacks, and unknown keys', async () => {
      await ctx
        .http()
        .post(`${API}/team/roles`)
        .set(bearer(owner))
        .send({ name: `Bad ${Date.now()}`, permissions: ['payments.refund'] })
        .expect(400);
      await ctx
        .http()
        .post(`${API}/team/roles`)
        .set(bearer(owner))
        .send({
          name: `Bad2 ${Date.now()}`,
          permissions: ['orders.view', 'made.up'],
        })
        .expect(400);
    });

    it('does not delete a role that still has members', async () => {
      const id = await roleId('Order Manager');
      await onboard('Order Manager');
      await ctx
        .http()
        .delete(`${API}/team/roles/${id}`)
        .set(bearer(owner))
        .expect(409);
    });
  });

  it('records role changes in the audit log, and the log cannot be edited or erased', async () => {
    const name = `Audited ${Date.now()}`;
    const created = await ctx
      .http()
      .post(`${API}/team/roles`)
      .set(bearer(owner))
      .send({ name, permissions: ['orders.view'] });
    expect(created.status).toBe(201);
    const log = await ctx
      .http()
      .get(`${API}/audit-logs?entityType=TeamRole&pageSize=5`)
      .set(bearer(owner));
    expect(log.status).toBe(200);
    expect(JSON.stringify(log.body.data)).toContain(name);
    expect(JSON.stringify(log.body.data)).not.toMatch(/password|passwordHash/i);

    await expect(
      prisma.auditLog.updateMany({ data: { summary: 'tampered' } }),
    ).rejects.toThrow(/append-only/);
    await expect(prisma.auditLog.deleteMany({})).rejects.toThrow(/append-only/);
  });

  describe('two-factor sign-in', () => {
    it('is required once on, and the code must be right', async () => {
      const { email, token } = await onboard('Order Manager');
      const begin = await ctx
        .http()
        .post(`${API}/auth/2fa/begin`)
        .set(bearer(token))
        .expect(200);
      const secret = begin.body.data.secret as string;
      const confirmCode = totpCode(secret);
      // Not on until confirmed with a real code.
      await ctx
        .http()
        .post(`${API}/auth/2fa/confirm`)
        .set(bearer(token))
        .send({ code: '000000' })
        .expect(400);
      await ctx
        .http()
        .post(`${API}/auth/2fa/confirm`)
        .set(bearer(token))
        .send({ code: confirmCode })
        .expect(200);

      const without = await signIn(ctx, email, password);
      expect(without.status).toBe(422);
      expect(without.body.message).toBe('Two-factor code required');
      expect(
        (await signIn(ctx, email, password, { totpCode: '000000' })).status,
      ).toBe(401);
      // The code that confirmed it is spent: a code is good once.
      expect(
        (await signIn(ctx, email, password, { totpCode: confirmCode })).status,
      ).toBe(401);
      // The next step's code (one step of drift is allowed) works, once.
      const next = totpCode(secret, Math.floor(Date.now() / 1000) + 30);
      expect(
        (await signIn(ctx, email, password, { totpCode: next })).status,
      ).toBe(200);
      expect(
        (await signIn(ctx, email, password, { totpCode: next })).status,
      ).toBe(401);
    });

    it('is not offered to customers', async () => {
      const phone = '01766' + String(Date.now()).slice(-6);
      const reg = await ctx
        .http()
        .post(`${API}/auth/register`)
        .send({ fullName: 'Cust Omer', phone, password: 'Sweet-Treats-9' })
        .expect(201);
      await ctx
        .http()
        .post(`${API}/auth/2fa/begin`)
        .set(bearer(reg.body.data.accessToken))
        .expect(403);
    });
  });
});
