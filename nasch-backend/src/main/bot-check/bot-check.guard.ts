import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { BOT_CHECK_HEADER } from './bot-check';
import { BotCheckService } from './bot-check.service';

/**
 * Requires a passing Turnstile token in the `x-bot-check` header (D-93) on
 * a public form route. Does nothing while Turnstile is not connected.
 */
@Injectable()
export class BotCheckGuard implements CanActivate {
  constructor(private readonly botCheck: BotCheckService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    await this.botCheck.assert(req.headers[BOT_CHECK_HEADER]);
    return true;
  }
}
