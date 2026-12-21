import { HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';

/**
 * CSRF defence for the two routes authenticated by the refresh *cookie*
 * (`/auth/refresh`, `/auth/logout`). Every other route takes a bearer token a
 * foreign page cannot attach, so it is not ambient-credential exposed.
 *
 * Browsers always send `Origin` on a cross-site POST. When present it must be
 * one of ours; when absent (server-to-server, curl) there is no browser to
 * attack, and `SameSite=Lax` on the cookie already withholds it cross-site.
 */
export function allowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const list = [env.FRONTEND_URL, ...(env.CORS_ORIGINS ?? '').split(',')]
    .map((o) => o?.trim().replace(/\/$/, ''))
    .filter((o): o is string => Boolean(o));
  return list.length ? list : ['http://localhost:3000'];
}

export function assertSameOrigin(
  req: Request,
  env: NodeJS.ProcessEnv = process.env,
) {
  const origin = req.get('origin');
  if (!origin) return;
  if (!allowedOrigins(env).includes(origin.replace(/\/$/, ''))) {
    throw new HttpException('Cross-site request refused', HttpStatus.FORBIDDEN);
  }
}
