import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isLocalEnvironment } from 'src/common/environment';
import {
  changedPaths,
  INDEXNOW_ENDPOINT,
  indexNowPayload,
  isIndexNowKey,
} from './indexnow';
import { IndexNowRepository } from './indexnow.repository';

const TIMEOUT_MS = 10_000;

/**
 * Sends changed public addresses to IndexNow. Off unless `INDEXNOW_KEY` is
 * set, and never from a developer machine or a test run (it would announce
 * localhost addresses to real search engines).
 */
@Injectable()
export class IndexNowService {
  private readonly logger = new Logger(IndexNowService.name);
  private readonly key: string | undefined;
  private readonly site: string | undefined;
  private readonly local: boolean;

  constructor(
    private readonly repo: IndexNowRepository,
    config: ConfigService,
  ) {
    const key = config.get<string>('INDEXNOW_KEY')?.trim();
    this.key = key && isIndexNowKey(key) ? key : undefined;
    this.site = config.get<string>('FRONTEND_URL') || undefined;
    this.local = isLocalEnvironment(config.get<string>('NODE_ENV'));
  }

  get enabled(): boolean {
    return !!(this.key && this.site && !this.local);
  }

  /**
   * Announce what changed in [since, now]. Returns how many addresses were
   * accepted; throws when the endpoint refuses, so the caller retries the
   * same window next time.
   */
  async submitChanges(since: Date, now: Date): Promise<number> {
    if (!this.enabled) return 0;
    const paths = changedPaths(await this.repo.changedSince(since, now));
    const body = indexNowPayload(this.site!, this.key!, paths);
    if (!body) return 0;
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // 200 OK and 202 Accepted are both success; 422/403 mean a key problem.
    if (res.status !== 200 && res.status !== 202)
      throw new Error(`IndexNow answered ${res.status}`);
    this.logger.log(`IndexNow told about ${body.urlList.length} addresses`);
    return body.urlList.length;
  }
}
