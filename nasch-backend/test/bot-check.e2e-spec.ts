import { randomBytes } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  API,
  bearer,
  createE2eApp,
  freshEmail,
  freshPhone,
  ownerToken,
  type E2eContext,
} from './e2e-app';

/**
 * Turnstile (D-93). Cloudflare is stood in for by a fetch spy: token "pass"
 * passes, "down" is an outage, anything else is refused.
 */
describe('bot check (e2e, D-93)', () => {
  let ctx: E2eContext;
  let prisma: PrismaService;
  let owner: string;
  let thanaId: string;
  let variantId: string;
  const api = () => ctx.http();
  const hex = (n = 6) => randomBytes(n).toString('hex');
  const realFetch = global.fetch;
  let verified: string[] = [];

  const turnstile = (enabled: boolean) =>
    api()
      .put(`${API}/integrations/turnstile`)
      .set(bearer(owner))
      .send({
        values: { siteKey: 'site-key-e2e', secretKey: 'secret-e2e' },
        enabled,
      })
      .expect(200);

  beforeAll(async () => {
    ctx = await createE2eApp();
    prisma = ctx.app.get(PrismaService);
    owner = await ownerToken(ctx);
    thanaId = (await prisma.thana.findFirstOrThrow()).id;
    const slug = `botcheck-${hex(5)}`;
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
    jest.spyOn(global, 'fetch').mockImplementation((input, init) => {
      if (typeof input !== 'string' || !input.includes('challenges.cloudflare'))
        return realFetch(input, init);
      const token = (init?.body as URLSearchParams).get('response')!;
      verified.push(token);
      if (token === 'down') return Promise.reject(new Error('ETIMEDOUT'));
      return Promise.resolve(
        new Response(
          JSON.stringify(
            token === 'pass'
              ? { success: true }
              : { success: false, 'error-codes': ['invalid-input-response'] },
          ),
        ),
      );
    });
  });
  beforeEach(() => {
    verified = [];
  });
  afterAll(async () => {
    await turnstile(false);
    jest.restoreAllMocks();
    await ctx.app.close();
  });

  it('is off until connected, then publishes only the site key', async () => {
    await turnstile(false);
    const off = await api().get(`${API}/bot-check`).expect(200);
    expect(off.body.data).toEqual({ siteKey: null });
    await api()
      .post(`${API}/newsletter/subscribe`)
      .send({ email: freshEmail() })
      .expect((r) => expect(r.status).toBeLessThan(300));
    expect(verified).toEqual([]);

    await turnstile(true);
    const on = await api().get(`${API}/bot-check`).expect(200);
    expect(on.body.data).toEqual({ siteKey: 'site-key-e2e' });
    expect(JSON.stringify(on.body)).not.toContain('secret-e2e');
  });

  it('guards the public forms: no token or a bad one is refused, an outage is not', async () => {
    await turnstile(true);
    const sub = (token?: string) => {
      const r = api()
        .post(`${API}/newsletter/subscribe`)
        .send({ email: freshEmail() });
      return token ? r.set('x-bot-check', token) : r;
    };
    expect((await sub()).status).toBe(403);
    expect((await sub('nope')).status).toBe(403);
    expect((await sub('pass')).status).toBeLessThan(300);
    expect((await sub('down')).status).toBeLessThan(300);
    expect(verified).toEqual(['nope', 'pass', 'down']);

    const reg = await api().post(`${API}/auth/register`).send({
      fullName: 'Bot Rahman',
      phone: freshPhone(),
      password: 'Str0ng-pass-123',
    });
    expect(reg.status).toBe(403);
  });

  it('checks a guest checkout once, and a retry still gets its order', async () => {
    await turnstile(true);
    const phone = freshPhone();
    const cart = hex(32);
    await api()
      .post(`${API}/cart/items`)
      .set('x-cart-token', cart)
      .send({ variantId, quantity: 1 })
      .expect(201);
    const key = hex(12);
    const order = (token: string) =>
      api()
        .post(`${API}/orders`)
        .set('x-cart-token', cart)
        .set('Idempotency-Key', key)
        .set('x-bot-check', token)
        .send({
          customerName: 'Nusrat Jahan',
          customerPhone: phone,
          address: {
            recipientName: 'Nusrat',
            phone,
            thanaId,
            line1: 'House 4, Road 2',
          },
          paymentMethod: 'COD',
        });
    expect((await order('nope')).status).toBe(403);
    expect((await order('pass')).status).toBe(201);
    // The token is spent; the retry is answered from the idempotency key.
    expect((await order('pass-again')).status).toBe(200);
    expect(verified).toEqual(['nope', 'pass']);
  });
});
