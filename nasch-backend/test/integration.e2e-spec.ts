import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshEmail,
  mailTo,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('integrations (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  const SECRET = 'sup3r-secret-store-password';

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
  });
  afterAll(() => ctx.app.close());

  it('seals a secret, never returns it, and keeps it when a blank is sent', async () => {
    const save = await ctx
      .http()
      .put(`${API}/integrations/sslcommerz`)
      .set(bearer(owner))
      .send({
        values: { storeId: 'nasch001', storePassword: SECRET, sandbox: 'true' },
        enabled: true,
      });
    expect(save.status).toBe(200);
    expect(JSON.stringify(save.body)).not.toContain(SECRET);
    const field = save.body.data.fields.find(
      (f: { key: string }) => f.key === 'storePassword',
    );
    expect(field).toMatchObject({ secret: true, value: null, isSet: true });

    const row = await prisma.integration.findUniqueOrThrow({
      where: { key: 'sslcommerz' },
    });
    expect(row.secretSealed).toBeTruthy();
    expect(row.secretSealed).not.toContain(SECRET);
    expect(JSON.stringify(row.config)).not.toContain(SECRET);

    // A blank secret leaves the stored one alone; a plain field changes.
    await ctx
      .http()
      .put(`${API}/integrations/sslcommerz`)
      .set(bearer(owner))
      .send({ values: { storePassword: '', storeId: 'nasch002' } })
      .expect(200);
    const list = await ctx
      .http()
      .get(`${API}/integrations`)
      .set(bearer(owner))
      .expect(200);
    const ssl = list.body.data.find(
      (i: { key: string }) => i.key === 'sslcommerz',
    );
    expect(ssl.enabled).toBe(true);
    expect(
      ssl.fields.find((f: { key: string }) => f.key === 'storeId').value,
    ).toBe('nasch002');
    expect(
      ssl.fields.find((f: { key: string }) => f.key === 'storePassword').isSet,
    ).toBe(true);
  });

  it('audits the change by field name only', async () => {
    const log = await ctx
      .http()
      .get(`${API}/audit-logs?entityType=Integration&pageSize=5`)
      .set(bearer(owner));
    const text = JSON.stringify(log.body.data);
    expect(text).toContain('SSLCommerz');
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain('nasch002');
  });

  it('refuses to enable with a required field missing, and unknown fields', async () => {
    await ctx
      .http()
      .put(`${API}/integrations/bkash`)
      .set(bearer(owner))
      .send({ values: { username: 'u' }, enabled: true })
      .expect(400);
    await ctx
      .http()
      .put(`${API}/integrations/bkash`)
      .set(bearer(owner))
      .send({ values: { nope: 'x' } })
      .expect(400);
    await ctx
      .http()
      .put(`${API}/integrations/unknown`)
      .set(bearer(owner))
      .send({ values: {} })
      .expect(404);
  });

  it('is the owner’s alone — not even a staff member with every permission', async () => {
    const email = freshEmail();
    const role = await prisma.teamRole.findUniqueOrThrow({
      where: { name: 'Super Admin' },
    });
    await ctx
      .http()
      .post(`${API}/team/invite`)
      .set(bearer(owner))
      .send({ fullName: 'Super Staff', email, roleId: role.id })
      .expect(201);
    const token = /token=([^\s&]+)/.exec(await mailTo(email))![1];
    await ctx
      .http()
      .post(`${API}/team/accept-invite`)
      .send({
        token: decodeURIComponent(token),
        password: 'Staff-Pass-Strong-3',
      })
      .expect(200);
    const login = await ctx
      .http()
      .post(`${API}/auth/login`)
      .send({ identifier: email, password: 'Staff-Pass-Strong-3' })
      .expect(200);
    const t = login.body.data.accessToken;
    await ctx.http().get(`${API}/integrations`).set(bearer(t)).expect(403);
    await ctx
      .http()
      .put(`${API}/integrations/smtp`)
      .set(bearer(t))
      .send({ values: {} })
      .expect(403);
    await ctx.http().get(`${API}/integrations`).expect(401);
  });
});
