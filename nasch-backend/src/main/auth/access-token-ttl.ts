import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

export const DEFAULT_ACCESS_TTL = '15m';
const logger = new Logger('AccessTokenTtl');
let warned = false;

/** A unit-less value would be read as seconds by the JWT library, silently: refuse it. */
export function accessTokenTtl(config: ConfigService): string {
  const raw = config.get<string>('ACCESS_SECRET_EXPIRES_IN')?.trim();
  if (raw && /^\d+\s*[a-z]+$/i.test(raw)) return raw;
  if (!warned) {
    warned = true;
    logger.warn(
      raw
        ? `ACCESS_SECRET_EXPIRES_IN="${raw}" has no unit; using ${DEFAULT_ACCESS_TTL}. Write it with one, e.g. 15m.`
        : `ACCESS_SECRET_EXPIRES_IN is not set; using ${DEFAULT_ACCESS_TTL}.`,
    );
  }
  return DEFAULT_ACCESS_TTL;
}
