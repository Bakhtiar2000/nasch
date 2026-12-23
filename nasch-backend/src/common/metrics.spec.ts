import {
  jobRuns,
  recordRequest,
  registry,
  routeLabel,
  runJob,
  statusClass,
} from './metrics';

const value = async (name: string, labels: Record<string, string>) => {
  const metric = (await registry.getMetricsAsJSON()).find(
    (m) => m.name === name,
  );
  const hit = metric?.values.find((v) =>
    Object.entries(labels).every(
      ([k, l]) => (v.labels as Record<string, unknown>)[k] === l,
    ),
  );
  return hit?.value ?? 0;
};

describe('request metrics', () => {
  it('labels by route pattern, never by the URL', () => {
    expect(
      routeLabel({ route: { path: '/api/v1/products/:slug' }, baseUrl: '' }),
    ).toBe('/products/:slug');
    expect(routeLabel({ route: { path: '/api/v1' }, baseUrl: '' })).toBe('/');
    expect(routeLabel({ route: undefined, baseUrl: '' })).toBe('unmatched');
  });

  it('groups statuses into classes', () => {
    expect(statusClass(201)).toBe('2xx');
    expect(statusClass(503)).toBe('5xx');
    expect(statusClass(0)).toBe('other');
  });

  it('counts a request and folds odd methods', async () => {
    recordRequest(
      { route: undefined, baseUrl: '', method: 'PROPFIND' },
      404,
      0.01,
    );
    expect(
      await value('nasch_http_requests_total', {
        method: 'OTHER',
        route: 'unmatched',
        status: '4xx',
      }),
    ).toBe(1);
  });
});

describe('runJob', () => {
  it('never rejects: a failure is logged and counted', async () => {
    const logger = { error: jest.fn() };
    await expect(
      runJob('notifications', logger, () =>
        Promise.reject(new Error('db down')),
      ),
    ).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(
      'Background job "notifications" failed: db down',
    );
    expect(
      await value('nasch_job_runs_total', {
        job: 'notifications',
        result: 'failure',
      }),
    ).toBe(1);
  });

  it('records the time of the last good run', async () => {
    const before = Math.floor(Date.now() / 1000);
    await runJob('stock-alerts', { error: jest.fn() }, () =>
      Promise.resolve(3),
    );
    expect(
      await value('nasch_job_last_success_timestamp_seconds', {
        job: 'stock-alerts',
      }),
    ).toBeGreaterThanOrEqual(before);
    jobRuns.reset();
  });
});
