import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jobFailed, jobSucceeded } from 'src/common/metrics';
import { runsSchedulers } from 'src/common/schedulers';
import { IndexNowService } from './indexnow.service';

const EVERY_MS = 10 * 60_000;
/** The first run looks this far back (a restart loses the last mark). */
const FIRST_LOOKBACK_MS = 15 * 60_000;
/** Windows overlap a little: a save committing across a tick is not missed. */
const OVERLAP_MS = 60_000;

/**
 * Every 10 minutes, announce the public pages that changed since the last
 * successful run. A failed run keeps its window for the next one. Several
 * instances send the same addresses twice at worst, which IndexNow ignores.
 */
@Injectable()
export class IndexNowScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(IndexNowScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private lastSuccess: Date | null = null;

  constructor(
    private readonly indexNow: IndexNowService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (!runsSchedulers(this.config) || !this.indexNow.enabled) return;
    this.timer = setInterval(() => void this.tick(), EVERY_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Never throws. */
  async tick(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const since = new Date(
        (this.lastSuccess?.getTime() ?? now.getTime() - FIRST_LOOKBACK_MS) -
          OVERLAP_MS,
      );
      const sent = await this.indexNow.submitChanges(since, now);
      this.lastSuccess = now;
      jobSucceeded('indexnow', now);
      return sent;
    } catch (e) {
      jobFailed(
        'indexnow',
        this.logger,
        e,
        'Search engines not told about changes',
      );
      return 0;
    } finally {
      this.running = false;
    }
  }
}
