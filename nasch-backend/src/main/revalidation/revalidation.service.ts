import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errorMessage } from 'src/common/errors';
import type { CacheTag } from './revalidation';

/** Changes this close together go out as one request. */
export const BATCH_MS = 250;
const TIMEOUT_MS = 3_000;

/**
 * Tells the storefront which cached reads a console change made stale
 * (`POST <REVALIDATE_URL>` with `Authorization: Bearer <REVALIDATE_SECRET>`).
 *
 * Never part of the change itself: it runs after the response, a failure is
 * logged and dropped, and the cache expires on its own within minutes anyway.
 * Off unless both variables are set.
 */
@Injectable()
export class RevalidationService {
  private readonly logger = new Logger(RevalidationService.name);
  private readonly url: string | undefined;
  private readonly secret: string | undefined;
  private pending = new Set<CacheTag>();
  private timer: NodeJS.Timeout | null = null;

  constructor(config: ConfigService) {
    this.url = config.get<string>('REVALIDATE_URL') || undefined;
    this.secret = config.get<string>('REVALIDATE_SECRET') || undefined;
  }

  get enabled(): boolean {
    return !!(this.url && this.secret);
  }

  revalidate(tags: readonly CacheTag[]): void {
    if (!this.enabled || tags.length === 0) return;
    for (const tag of tags) this.pending.add(tag);
    this.timer ??= setTimeout(() => void this.flush(), BATCH_MS);
  }

  /** Sends what is pending now. Resolves either way. */
  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const tags = [...this.pending];
    this.pending = new Set();
    if (tags.length === 0 || !this.enabled) return;
    try {
      const res = await fetch(this.url!, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.secret}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ tags }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`answered ${res.status}`);
    } catch (e) {
      // Never the URL: it is internal, and logs leave the building.
      this.logger.warn(
        `Storefront cache not refreshed (${tags.join(', ')}): ${errorMessage(e)}. It expires on its own within minutes.`,
      );
    }
  }
}
