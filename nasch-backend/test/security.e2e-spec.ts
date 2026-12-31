import { API, createE2eApp, type E2eContext } from './e2e-app';

/**
 * The release threat checklist's API-wide controls (SECURITY.md §3, §8):
 * what every answer carries, whatever the route. Route-level access control
 * is `route-permissions.spec.ts` and each module's own e2e.
 */
describe('API-wide security controls (e2e)', () => {
  let ctx: E2eContext;
  const api = () => ctx.http();

  beforeAll(async () => {
    ctx = await createE2eApp();
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('never lets a shared cache keep an answer, success or error', async () => {
    for (const res of [
      await api().get(`${API}/categories/tree`).expect(200),
      await api().get(`${API}/products/no-such-product`).expect(404),
      await api().post(`${API}/auth/refresh`).expect(401),
      await api().get(`${API}/cart`).set('x-cart-token', 'a'.repeat(64)),
      await api().get('/health').expect(200),
    ])
      expect(res.headers['cache-control']).toBe('no-store');
  });

  it('sends helmet headers and no framework banner', async () => {
    const res = await api().get(`${API}/categories/tree`).expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('answers CORS only for the storefront origin', async () => {
    const evil = await api()
      .options(`${API}/categories/tree`)
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    const own = await api()
      .options(`${API}/categories/tree`)
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'GET');
    expect(own.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
  });

  it('refuses unknown fields and oversized bodies, and leaks no internals', async () => {
    const extra = await api()
      .post(`${API}/auth/login`)
      .send({ identifier: '01700000000', password: 'x', role: 'OWNER' })
      .expect(400);
    expect(JSON.stringify(extra.body)).toMatch(/role should not exist/);

    await api()
      .post(`${API}/auth/login`)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ identifier: 'x'.repeat(120_000) }))
      .expect(413);

    // A malformed id reaches the database layer only as a validation error.
    const bad = await api()
      .get(`${API}/products/%E0%A4%A`)
      .catch((e) => e);
    const text = JSON.stringify(bad.body ?? {});
    expect(text).not.toMatch(/prisma|stack|at [A-Za-z]+\.|node_modules/i);
  });

  it('does not echo a phone or tracking token back in an error body', async () => {
    const miss = await api()
      .get(`${API}/orders/track`)
      .query({ number: 'NSC-0000001', phone: '01712345678' })
      .expect(404);
    expect(miss.body.path).toMatch(/^\/api\/v1\/orders\/track/);
    expect(JSON.stringify(miss.body)).not.toContain('1712345678');
    const link = await api()
      .get(`${API}/orders/track`)
      .query({ number: 'NSC-0000001', t: 'A'.repeat(22) })
      .expect(404);
    expect(JSON.stringify(link.body)).not.toContain('A'.repeat(22));
  });
});
