import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { registry } from 'src/common/metrics';
// Registers the shedding instruments the alert rules also name.
import 'src/common/load-shedding.middleware';
import type { MetricsRepository } from './metrics.repository';
import { MetricsService, outboxLagSeconds } from './metrics.service';

const service = (outbox: MetricsRepository['outbox']) => {
  const s = new MetricsService({ outbox } as MetricsRepository);
  s.onModuleInit();
  return s;
};
const line = (body: string, name: string) =>
  body.split('\n').find((l) => l.startsWith(`${name} `));

describe('MetricsService', () => {
  const now = new Date('2026-12-23T10:00:00Z');

  it('measures lag only from messages that are due', () => {
    expect(
      outboxLagSeconds({ pending: 4, failed: 0, oldestDueAt: null }, now),
    ).toBe(0);
    expect(
      outboxLagSeconds(
        {
          pending: 1,
          failed: 0,
          oldestDueAt: new Date('2026-12-23T09:50:00Z'),
        },
        now,
      ),
    ).toBe(600);
  });

  it('serves outbox figures and the process figures', async () => {
    const s = service(() =>
      Promise.resolve({
        pending: 3,
        failed: 1,
        oldestDueAt: new Date('2026-12-23T09:59:30Z'),
      }),
    );
    const { body, contentType } = await s.scrape(now);
    expect(contentType).toContain('text/plain');
    expect(line(body, 'nasch_notifications_pending')).toBe(
      'nasch_notifications_pending 3',
    );
    expect(line(body, 'nasch_notifications_failed')).toBe(
      'nasch_notifications_failed 1',
    );
    expect(line(body, 'nasch_notifications_due_lag_seconds')).toBe(
      'nasch_notifications_due_lag_seconds 30',
    );
    expect(line(body, 'nasch_metrics_database_up')).toBe(
      'nasch_metrics_database_up 1',
    );
    expect(body).toContain('process_resident_memory_bytes');
  });

  it('still answers when the database does not, and says so', async () => {
    const s = service(() => Promise.reject(new Error('connection refused')));
    jest.spyOn(s['logger'], 'error').mockImplementation(() => undefined);
    const { body } = await s.scrape(now);
    expect(line(body, 'nasch_metrics_database_up')).toBe(
      'nasch_metrics_database_up 0',
    );
  });
});

describe('alert rules', () => {
  it('name only metrics the API exports', async () => {
    service(() =>
      Promise.resolve({ pending: 0, failed: 0, oldestDueAt: null }),
    );
    const rules = readFileSync(
      join(__dirname, '..', '..', '..', 'ops', 'prometheus-alerts.yml'),
      'utf8',
    );
    const exported = new Set(
      (await registry.getMetricsAsJSON()).map((m) => m.name),
    );
    const referenced = [
      ...new Set(
        [...rules.matchAll(/\b((?:nasch|process|nodejs)_[a-z0-9_]+)/g)].map(
          (m) => m[1].replace(/_(bucket|sum|count)$/, ''),
        ),
      ),
    ];
    expect(referenced.length).toBeGreaterThan(5);
    expect(referenced.filter((n) => !exported.has(n))).toEqual([]);
  });
});
