import { Logger } from '@nestjs/common';
import { HealthService } from './health.service';
import { HealthRepository } from './health.repository';

describe('HealthService', () => {
  let service: HealthService;
  let repo: { ping: jest.Mock };

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterAll(() => jest.restoreAllMocks());

  beforeEach(() => {
    repo = { ping: jest.fn().mockResolvedValue(undefined) };
    service = new HealthService(repo as unknown as HealthRepository);
  });

  describe('liveness', () => {
    it('answers without touching the database', () => {
      const report = service.liveness();

      // The whole point: a database blip must not make a platform restart
      // every instance, which would turn an outage into a crash loop.
      expect(repo.ping).not.toHaveBeenCalled();
      expect(report.status).toBe('ok');
      expect(report.uptimeSeconds).toBeGreaterThanOrEqual(0);
    });
  });

  describe('readiness', () => {
    it('is ready when the database answers', async () => {
      const report = await service.readiness();

      expect(repo.ping).toHaveBeenCalled();
      expect(report.ready).toBe(true);
      expect(report.checks.database.ok).toBe(true);
    });

    it('is not ready when the database throws', async () => {
      repo.ping.mockRejectedValue(new Error('connection refused'));

      const report = await service.readiness();

      expect(report.ready).toBe(false);
      expect(report.checks.database.ok).toBe(false);
    });

    it('never returns the driver’s own message', async () => {
      // This endpoint is deliberately unauthenticated, and a driver error names
      // hosts, users and ports.
      repo.ping.mockRejectedValue(
        new Error('connect ECONNREFUSED 10.0.0.4:5432 user=nasch_prod'),
      );

      const report = await service.readiness();

      expect(JSON.stringify(report)).not.toContain('10.0.0.4');
      expect(JSON.stringify(report)).not.toContain('nasch_prod');
      expect(report.checks.database.error).toBe('unreachable');
    });

    it('gives up rather than hanging when the database never answers', async () => {
      jest.useFakeTimers();
      // A ping that never settles is what an unreachable database actually
      // looks like. Without a deadline the probe hangs until the driver's own
      // timeout, the monitor times out first, and the platform learns nothing.
      repo.ping.mockReturnValue(new Promise(() => {}));

      const pending = service.readiness();
      await jest.advanceTimersByTimeAsync(3000);
      const report = await pending;

      expect(report.ready).toBe(false);
      jest.useRealTimers();
    });

    it('reports how long the check took either way', async () => {
      const ok = await service.readiness();
      expect(ok.checks.database.latencyMs).toBeGreaterThanOrEqual(0);

      repo.ping.mockRejectedValue(new Error('nope'));
      const failed = await service.readiness();
      expect(failed.checks.database.latencyMs).toBeGreaterThanOrEqual(0);
    });
  });
});
