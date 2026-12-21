import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

describe('profile, addresses, locations, settings, uploads (e2e)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let thanaId: string;

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    thanaId = (
      await prisma.thana.findFirstOrThrow({ where: { name: 'Gulshan' } })
    ).id;
  });
  afterAll(() => ctx.app.close());

  const customer = async () => {
    const phone = freshPhone();
    const res = await ctx
      .http()
      .post(`${API}/auth/register`)
      .send({ fullName: 'Ayesha Rahman', phone, password: 'Sweet-Treats-9' })
      .expect(201);
    return {
      token: res.body.data.accessToken as string,
      id: res.body.data.user.id as string,
    };
  };
  const addr = (extra: object = {}) => ({
    recipientName: 'Ayesha',
    phone: '01712345678',
    thanaId,
    line1: 'House 12, Road 5',
    postalCode: '1212',
    ...extra,
  });

  describe('locations', () => {
    it('walks division → district → thana, anonymously', async () => {
      const div = await ctx
        .http()
        .get(`${API}/locations/divisions`)
        .expect(200);
      expect(div.body.data).toHaveLength(8);
      const dhaka = div.body.data.find(
        (d: { name: string }) => d.name === 'Dhaka',
      );
      const dis = await ctx
        .http()
        .get(`${API}/locations/districts?parentId=${dhaka.id}`)
        .expect(200);
      expect(dis.body.data.length).toBeGreaterThan(5);
      const dd = dis.body.data.find(
        (d: { name: string }) => d.name === 'Dhaka',
      );
      const th = await ctx
        .http()
        .get(`${API}/locations/thanas?parentId=${dd.id}`)
        .expect(200);
      expect(th.body.data.map((t: { name: string }) => t.name)).toContain(
        'Gulshan',
      );
    });

    it('switching a place off removes it from the lists and stops addresses there', async () => {
      const { token } = await customer();
      const owner = await ownerToken(ctx);
      const t = await prisma.thana.findFirstOrThrow({
        where: { name: 'Badda' },
      });
      await ctx
        .http()
        .patch(`${API}/locations/thana/${t.id}`)
        .set(bearer(owner))
        .send({ isActive: false })
        .expect(200);
      try {
        await ctx
          .http()
          .post(`${API}/users/me/addresses`)
          .set(bearer(token))
          .send(addr({ thanaId: t.id }))
          .expect(400);
        const list = await ctx
          .http()
          .get(`${API}/locations/thanas?parentId=${t.districtId}`);
        expect(list.body.data.map((x: { id: string }) => x.id)).not.toContain(
          t.id,
        );
      } finally {
        await ctx
          .http()
          .patch(`${API}/locations/thana/${t.id}`)
          .set(bearer(owner))
          .send({ isActive: true })
          .expect(200);
      }
    });
  });

  describe('address book', () => {
    it('makes the first address the default and validates the postcode and phone', async () => {
      const { token } = await customer();
      const first = await ctx
        .http()
        .post(`${API}/users/me/addresses`)
        .set(bearer(token))
        .send(addr());
      expect(first.status).toBe(201);
      expect(first.body.data.isDefault).toBe(true);
      expect(first.body.data.phone).toBe('+8801712345678');
      await ctx
        .http()
        .post(`${API}/users/me/addresses`)
        .set(bearer(token))
        .send(addr({ postalCode: '12' }))
        .expect(400);
      await ctx
        .http()
        .post(`${API}/users/me/addresses`)
        .set(bearer(token))
        .send(addr({ phone: '12345' }))
        .expect(400);
    });

    it('an edit archives the old row and writes a new one — the old row is never changed', async () => {
      const { token, id } = await customer();
      const created = await ctx
        .http()
        .post(`${API}/users/me/addresses`)
        .set(bearer(token))
        .send(addr());
      const oldId = created.body.data.id as string;
      const edited = await ctx
        .http()
        .put(`${API}/users/me/addresses/${oldId}`)
        .set(bearer(token))
        .send(addr({ line1: 'Flat 4B, Road 9' }));
      expect(edited.status).toBe(200);
      expect(edited.body.data.id).not.toBe(oldId);
      const old = await prisma.address.findUniqueOrThrow({
        where: { id: oldId },
      });
      expect(old.line1).toBe('House 12, Road 5');
      expect(old.archivedAt).not.toBeNull();
      const list = await ctx
        .http()
        .get(`${API}/users/me/addresses`)
        .set(bearer(token));
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].line1).toBe('Flat 4B, Road 9');
      expect(
        await prisma.address.count({
          where: { userId: id, isDefault: true, archivedAt: null },
        }),
      ).toBe(1);
    });

    it("never lets one customer read, edit or remove another's address", async () => {
      const a = await customer();
      const b = await customer();
      const created = await ctx
        .http()
        .post(`${API}/users/me/addresses`)
        .set(bearer(a.token))
        .send(addr());
      const id = created.body.data.id;
      await ctx
        .http()
        .put(`${API}/users/me/addresses/${id}`)
        .set(bearer(b.token))
        .send(addr({ line1: 'Hijacked' }))
        .expect(404);
      await ctx
        .http()
        .delete(`${API}/users/me/addresses/${id}`)
        .set(bearer(b.token))
        .expect(404);
      expect(
        (await ctx.http().get(`${API}/users/me/addresses`).set(bearer(b.token)))
          .body.data,
      ).toHaveLength(0);
      expect(
        (await prisma.address.findUniqueOrThrow({ where: { id } })).line1,
      ).toBe('House 12, Road 5');
    });

    it('removing archives, it does not delete', async () => {
      const { token } = await customer();
      const created = await ctx
        .http()
        .post(`${API}/users/me/addresses`)
        .set(bearer(token))
        .send(addr());
      await ctx
        .http()
        .delete(`${API}/users/me/addresses/${created.body.data.id}`)
        .set(bearer(token))
        .expect(200);
      expect(
        await prisma.address.count({ where: { id: created.body.data.id } }),
      ).toBe(1);
      expect(
        (await ctx.http().get(`${API}/users/me/addresses`).set(bearer(token)))
          .body.data,
      ).toHaveLength(0);
    });

    it('requires a sign-in', async () => {
      await ctx.http().get(`${API}/users/me/addresses`).expect(401);
    });
  });

  describe('settings', () => {
    it('exposes only public keys anonymously, and never a private one', async () => {
      const res = await ctx.http().get(`${API}/settings/public`).expect(200);
      expect(res.body.data['store.name']).toBeDefined();
      expect(res.body.data['auth.requireStaffTwoFactor']).toBeUndefined();
    });

    it('validates a value, refuses an unknown key, and audits a change', async () => {
      const owner = await ownerToken(ctx);
      await ctx
        .http()
        .patch(`${API}/settings`)
        .set(bearer(owner))
        .send({ values: { 'order.unpaidExpiryMinutes': 3 } })
        .expect(400);
      await ctx
        .http()
        .patch(`${API}/settings`)
        .set(bearer(owner))
        .send({ values: { 'no.such.key': 1 } })
        .expect(400);
      await ctx
        .http()
        .patch(`${API}/settings`)
        .set(bearer(owner))
        .send({ values: { 'store.name': '<script>' } })
        .expect(400);
      await ctx
        .http()
        .patch(`${API}/settings`)
        .set(bearer(owner))
        .send({ values: { 'store.supportPhone': '09600000000' } })
        .expect(200);
      expect(
        (await ctx.http().get(`${API}/settings/public`)).body.data[
          'store.supportPhone'
        ],
      ).toBe('09600000000');
      const log = await ctx
        .http()
        .get(`${API}/audit-logs?entityType=Setting&pageSize=3`)
        .set(bearer(owner));
      expect(JSON.stringify(log.body.data)).toContain('Support phone');
      await ctx
        .http()
        .patch(`${API}/settings`)
        .set(bearer(owner))
        .send({ values: { 'store.supportPhone': null } })
        .expect(200);
    });

    it('is forbidden to a customer', async () => {
      const { token } = await customer();
      await ctx
        .http()
        .patch(`${API}/settings`)
        .set(bearer(token))
        .send({ values: { 'store.name': 'Hacked' } })
        .expect(403);
    });
  });

  describe('uploads', () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );

    it('stores a real image and serves it anonymously', async () => {
      const owner = await ownerToken(ctx);
      const res = await ctx
        .http()
        .post(`${API}/uploads/image`)
        .set(bearer(owner))
        .attach('file', png, { filename: 'dot.png', contentType: 'image/png' });
      expect(res.status).toBe(201);
      const url = res.body.data.url as string;
      expect(url).toMatch(/\/media\/[0-9a-f-]{36}\.png$/);
      expect((await fetch(url)).status).toBe(200);
    });

    it('refuses a file whose bytes are not the declared type', async () => {
      const owner = await ownerToken(ctx);
      const res = await ctx
        .http()
        .post(`${API}/uploads/image`)
        .set(bearer(owner))
        .attach('file', Buffer.from('<script>alert(1)</script>'), {
          filename: 'x.png',
          contentType: 'image/png',
        });
      expect(res.status).toBe(415);
    });

    it('refuses a type outside the allow-list', async () => {
      const owner = await ownerToken(ctx);
      const res = await ctx
        .http()
        .post(`${API}/uploads/image`)
        .set(bearer(owner))
        .attach('file', Buffer.from('MZ'), {
          filename: 'x.exe',
          contentType: 'application/x-msdownload',
        });
      expect([400, 415]).toContain(res.status);
    });

    it('is forbidden to customers and anonymous callers', async () => {
      const { token } = await customer();
      await ctx
        .http()
        .post(`${API}/uploads/image`)
        .set(bearer(token))
        .attach('file', png, { filename: 'a.png', contentType: 'image/png' })
        .expect(403);
      await ctx
        .http()
        .post(`${API}/uploads/image`)
        .attach('file', png, { filename: 'a.png', contentType: 'image/png' })
        .expect(401);
    });
  });

  it('answers /health at the root and the API under /api/v1', async () => {
    await ctx.http().get('/health').expect(200);
    const ready = await ctx.http().get('/health/ready').expect(200);
    expect(ready.body.data.ready).toBe(true);
    await ctx.http().get(`${API}/definitely-not-a-route`).expect(404);
  });
});
