import { Injectable, Logger } from '@nestjs/common';
import { HealthRepository } from './health.repository';

export interface LivenessReport {
  status: 'ok';
  uptimeSeconds: number;
}

export interface ReadinessReport {
  ready: boolean;
  checks: {
    database: {
      ok: boolean;
      latencyMs: number;
      /** Present only when the check failed. Never the raw driver message. */
      error?: string;
    };
  };
}

/** How long the database check may take before it counts as a failure. */
const DATABASE_TIMEOUT_MS = 3000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly healthRepository: HealthRepository) {}

  liveness(): LivenessReport {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }

  /**
   * A readiness check has to have its own deadline.
   *
   * Without one, an unreachable database does not make this endpoint fail — it
   * makes it *hang*, until the driver's own timeout, which is far longer than
   * any monitor waits. The probe then times out rather than answering, and the
   * platform learns nothing except that the check is slow. Answering "not
   * ready" in three seconds is worth much more than answering accurately in
   * thirty.
   */
  async readiness(): Promise<ReadinessReport> {
    const startedAt = Date.now();
    let timer: NodeJS.Timeout | undefined;

    try {
      // The loser of the race has to be cleaned up. A `setTimeout` inside
      // `Promise.race` keeps running after the ping wins, so without the
      // `finally` below every *successful* check would leave a three-second
      // timer pending — holding the event loop open and delaying shutdown by
      // up to that long on every probe.
      await Promise.race([
        this.healthRepository.ping(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`timed out after ${DATABASE_TIMEOUT_MS}ms`)),
            DATABASE_TIMEOUT_MS,
          );
        }),
      ]);

      return {
        ready: true,
        checks: {
          database: { ok: true, latencyMs: Date.now() - startedAt },
        },
      };
    } catch (error) {
      // The reason is logged in full; what the endpoint returns is a short
      // line, because this is one of the few endpoints that is deliberately
      // unauthenticated and a driver error names hosts, users and ports.
      this.logger.error('Readiness check failed', error);

      return {
        ready: false,
        checks: {
          database: {
            ok: false,
            latencyMs: Date.now() - startedAt,
            error: 'unreachable',
          },
        },
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
