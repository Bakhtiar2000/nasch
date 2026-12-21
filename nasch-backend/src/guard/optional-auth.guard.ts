import { ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard, bearerToken } from './auth.guard';

/**
 * For routes a guest may use as well as a signed-in customer (cart, checkout).
 * No token: carry on with no user. A token: it must be valid, exactly as
 * `AuthGuard` — a bad token is a 401, never silently a guest.
 */
@Injectable()
export class OptionalAuthGuard extends AuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (!bearerToken(request)) return true;
    return super.canActivate(context);
  }
}
