import { createE2eApp, type E2eContext } from './e2e-app';

const TOKEN = 'e2e-metrics-token-0123456789abcdef-xyz';

describe('metrics (e2e)', () => {
  let ctx: E2eContext;
  const before = process.env.METRICS_TOKEN;

  beforeAll(async () => {
    process.env.METRICS_TOKEN = TOKEN;
    ctx = await createE2eApp();
  });
  afterAll(async () => {
    await ctx.app.close();
    if (before === undefined) delete process.env.METRICS_TOKEN;
    else process.env.METRICS_TOKEN = before;
  });

  it('is invisible without the token, and outside the API prefix', async () => {
    await ctx.http().get('/metrics').expect(404);
    await ctx
      .http()
      .get('/metrics')
      .set('Authorization', 'Bearer nope')
      .expect(404);
    await ctx
      .http()
      .get('/api/v1/metrics')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(404);
  });

  it('serves Prometheus text with request, outbox and process figures', async () => {
    await ctx.http().get('/api/v1/categories/tree').expect(200);
    const res = await ctx
      .http()
      .get('/metrics')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toMatch(
      /nasch_http_requests_total\{method="GET",route="\/categories\/tree",status="2xx"\} \d+/,
    );
    expect(res.text).toMatch(/^nasch_notifications_pending \d+$/m);
    expect(res.text).toMatch(/^nasch_metrics_database_up 1$/m);
    expect(res.text).toContain('process_resident_memory_bytes');
  });
});
