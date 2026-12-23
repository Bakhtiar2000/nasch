import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { REVALIDATES, type CacheTag } from './revalidation';
import { RevalidationService } from './revalidation.service';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Runs `@Revalidates(...)` after a change that succeeded (D-55). */
@Injectable()
export class RevalidationInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly revalidation: RevalidationService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Request>();
    if (!MUTATING.has(req.method)) return next.handle();
    const tags = [
      ...new Set(
        this.reflector.getAllAndMerge<CacheTag[]>(REVALIDATES, [
          context.getHandler(),
          context.getClass(),
        ]),
      ),
    ];
    if (tags.length === 0) return next.handle();
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      tap({
        complete: () => {
          if (res.statusCode < 400) this.revalidation.revalidate(tags);
        },
      }),
    );
  }
}
