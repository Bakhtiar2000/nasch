import { Logger, OnModuleDestroy } from '@nestjs/common';
import {
  ThrottlerStorage,
  ThrottlerStorageService,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { DEFAULT_THROTTLE } from './throttle';

/** How often a Redis outage is logged while it lasts, not once per request. */
const OUTAGE_LOG_EVERY_MS = 60_000;

/**
 * Rate-limit counters in Redis, with this process's memory as the fallback.
 *
 * In memory, each instance counts on its own, so N instances allow N times
 * every limit — a login limit of 10 a minute becomes 10 × N. Redis gives every
 * instance one shared count.
 *
 * **A Redis outage must not become a shop outage.** The stock Redis storage
 * rejects when Redis is unreachable, and the global guard turns a rejection
 * into a 500 on every request, checkout included. So a failed increment is answered from memory
 * instead: limits become per-instance again for as long as the outage lasts,
 * which is exactly how a single instance runs every day. The outage is logged
 * once a minute, not once a request.
 *
 * Commands fail fast while disconnected (`enableOfflineQueue: false`, one
 * retry), so the fallback costs a refused socket write, not a request held
 * open while ioredis waits for a server that is not there.
 */
export class ResilientThrottlerStorage
  implements ThrottlerStorage, OnModuleDestroy
{
  private readonly logger = new Logger('Throttler');
  private readonly memory = new ThrottlerStorageService();
  private lastOutageLog = 0;

  constructor(private readonly shared: ThrottlerStorage & OnModuleDestroy) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): ReturnType<ThrottlerStorage['increment']> {
    try {
      return await this.shared.increment(
        key,
        ttl,
        limit,
        blockDuration,
        throttlerName,
      );
    } catch (error) {
      const now = Date.now();
      if (now - this.lastOutageLog >= OUTAGE_LOG_EVERY_MS) {
        this.lastOutageLog = now;
        this.logger.warn(
          `Redis is unreachable; rate limits are counted per instance until it returns (${
            error instanceof Error ? error.message : String(error)
          })`,
        );
      }
      return this.memory.increment(
        key,
        ttl,
        limit,
        blockDuration,
        throttlerName,
      );
    }
  }

  onModuleDestroy() {
    this.shared.onModuleDestroy();
    this.memory.onApplicationShutdown();
  }
}

/**
 * The throttler's options: shared counters when `REDIS_URL` is set, this
 * process's memory otherwise. One instance needs nothing; set `REDIS_URL`
 * before running a second (`INFRASTRUCTURE_AUDIT.md`).
 */
export function throttlerOptions(
  redisUrl: string | undefined,
): Exclude<ThrottlerModuleOptions, unknown[]> {
  const url = redisUrl?.trim();
  if (!url) return { throttlers: [DEFAULT_THROTTLE] };

  // Given a URL rather than a client, the Redis storage owns the connection
  // and closes it on shutdown.
  const shared = new ThrottlerStorageRedisService(url, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 2_000,
    // Never give up reconnecting: the fallback carries the load meanwhile.
    retryStrategy: (attempt) => Math.min(attempt * 500, 10_000),
  });
  // ioredis emits 'error' on every failed reconnect; unhandled, that is an
  // uncaught exception. The storage logs the outage itself.
  shared.redis.on('error', () => undefined);

  return {
    throttlers: [DEFAULT_THROTTLE],
    storage: new ResilientThrottlerStorage(shared),
  };
}
