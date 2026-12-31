import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { botChecks } from 'src/common/metrics';
import { IntegrationService } from 'src/main/integration/integration.service';
import {
  BOT_CHECK_MESSAGE,
  SITEVERIFY_URL,
  VERIFY_TIMEOUT_MS,
  plausibleToken,
  readVerdict,
  type BotCheckResult,
} from './bot-check';

/**
 * Turnstile bot checks (M-60, D-93). Off until the owner connects Turnstile
 * in Settings → Integrations; then a protected request needs a token the
 * page got from Cloudflare, verified here server to server.
 */
@Injectable()
export class BotCheckService {
  private readonly logger = new Logger(BotCheckService.name);

  constructor(private readonly integrations: IntegrationService) {}

  /** The public site key the page renders the check with, or null when off. */
  async siteKey(): Promise<string | null> {
    const t = await this.integrations.resolve('turnstile');
    return t.enabled && t.values.siteKey ? t.values.siteKey : null;
  }

  /** Throws 403 unless the token passes (or the check is off or unreachable). */
  async assert(token: unknown): Promise<void> {
    const t = await this.integrations.resolve('turnstile');
    if (!t.enabled || !t.values.secretKey) return;
    const result = plausibleToken(token)
      ? await this.verify(t.values.secretKey, token)
      : 'refused';
    botChecks.inc({ result });
    if (result === 'refused')
      throw new HttpException(BOT_CHECK_MESSAGE, HttpStatus.FORBIDDEN);
  }

  private async verify(secret: string, token: string): Promise<BotCheckResult> {
    try {
      const res = await fetch(SITEVERIFY_URL, {
        method: 'POST',
        body: new URLSearchParams({ secret, response: token }),
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      });
      const body: unknown = await res.json().catch(() => null);
      const verdict = readVerdict(res.status, body);
      if (verdict === 'unavailable')
        this.logger.warn(
          `Turnstile could not decide (HTTP ${res.status}); request allowed`,
        );
      return verdict;
    } catch (e) {
      this.logger.warn(
        `Turnstile unreachable (${e instanceof Error ? e.name : 'error'}); request allowed`,
      );
      return 'unavailable';
    }
  }
}
