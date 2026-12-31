import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { Observable, concatMap } from 'rxjs';
import { AuditAction, UserRole } from 'src/generated/prisma';
import { redactUrl } from 'src/common/redact';
import {
  AuditRequestContext,
  SKIP_AUDIT,
  type AuditBuffer,
  type AuditEvent,
} from './audit-context';
import { AuditService, type AuditOrigin } from './audit.service';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Whose every change is recorded. Customers' shopping is not (Module 19). */
const CONSOLE_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.OWNER,
  UserRole.STAFF,
]);

/**
 * Records every successful change made through the store API (Module 19).
 *
 * For each mutating request to a shop it opens an `AuditBuffer`, lets the
 * handler run, and once the handler has answered with a 2xx or 3xx writes:
 *
 * - the events services recorded explicitly — a price change with the old
 *   and new price, a status change, a sign-in — whoever made the request; or
 * - when there were none, one generic entry, but only for a console user
 *   (owner, admin, staff): who, which route, which record. **Never the body**,
 *   which is where passwords and tokens travel, and no filter list stays right
 *   as endpoints are added.
 *
 * A request that fails writes nothing: whatever it recorded did not happen.
 * Generic coverage means a new endpoint is audited without anyone
 * remembering to; explicit events are where the detail is.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly audit: AuditService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    if (!MUTATING.has(req.method)) {
      return next.handle();
    }

    // Guards have run, so `req.user` is whoever `AuthGuard` found.
    const buffer: AuditBuffer = {
      events: [],
      createdId: null,
      origin: {
        userId: req.user?.id ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
        route: routePattern(req),
      },
    };
    let flushed: Promise<void> | null = null;
    const flushOnce = () =>
      (flushed ??= this.flush(context, req, res, buffer).catch(() => {}));
    holdResponseUntilWritten(res, buffer, flushOnce);

    return new Observable((subscriber) =>
      // The handler must run inside the buffer's scope, so the services it
      // calls find it. Subscribing here is what starts the handler.
      AuditRequestContext.run(buffer, () =>
        next
          .handle()
          .pipe(
            // A handler that answered some other way (a redirect, a returned
            // value) is written here, once it has finished.
            concatMap(async (value: unknown) => {
              await flushOnce();
              return value;
            }),
          )
          .subscribe(subscriber),
      ),
    );
  }

  private async flush(
    context: ExecutionContext,
    req: Request,
    res: Response,
    buffer: AuditBuffer,
  ) {
    if (res.statusCode >= 400) return;
    const origin: AuditOrigin = buffer.origin;

    if (buffer.events.length > 0) {
      await this.audit.write(buffer.events, origin);
      return;
    }

    const skip = this.reflector.getAllAndOverride<boolean | undefined>(
      SKIP_AUDIT,
      [context.getHandler(), context.getClass()],
    );
    if (skip || !req.user || !CONSOLE_ROLES.has(req.user.role)) return;

    await this.audit.write([genericEvent(context, req, buffer)], origin);
  }
}

/** The entry for a console change no service described itself. */
export function genericEvent(
  context: ExecutionContext,
  req: Request,
  buffer: AuditBuffer,
): AuditEvent {
  const params = (req.params ?? {}) as Record<string, string | undefined>;
  const hasParams = Object.keys(params).length > 0;
  return {
    action: actionFor(req.method, hasParams),
    entityType: context.getClass().name.replace(/Controller$/, '') || 'Unknown',
    entityId: params.id ?? Object.values(params)[0] ?? buffer.createdId,
    summary: humanise(context.getHandler().name),
  };
}

/**
 * A POST to a collection creates; a POST to a record (`/order/:id/cancel`)
 * acts on one that exists.
 */
export function actionFor(method: string, hasParams: boolean): AuditAction {
  if (method === 'DELETE') return AuditAction.DELETE;
  if (method === 'POST' && !hasParams) return AuditAction.CREATE;
  return AuditAction.UPDATE;
}

/** `updateOrderStatus` → "Update order status". */
export function humanise(handlerName: string): string {
  const words = handlerName
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Change';
}

/**
 * "PATCH /order/:id/status" — the route's pattern, never the URL, which can
 * carry a value. When Express has no pattern, the path redacted as the logger
 * redacts it, without its query string.
 */
export function routePattern(req: Request): string {
  const pattern = (req.route as { path?: unknown } | undefined)?.path;
  const path =
    typeof pattern === 'string'
      ? pattern
      : redactUrl((req.originalUrl ?? req.url ?? '').split('?')[0]);
  return `${req.method} ${path}`.slice(0, 200);
}

/** The audit origin of a request, for an entry a GET writes itself (exports). */
export function requestOrigin(req: Request): AuditOrigin {
  return {
    userId: req.user?.id ?? null,
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
    route: routePattern(req),
  };
}

/**
 * Every handler answers through `sendResponse` → `res.json`, so this is the
 * moment a request has succeeded. The entries are written *before* the
 * answer leaves: an admin who saves and then opens the log sees the save, and
 * a process that dies after answering has not lost the record of what it did.
 * An error answer (the filter's 4xx/5xx) goes straight through and writes
 * nothing.
 *
 * Also notes `data.id` from a create's answer, so "who created this product"
 * has an answer although the route named no product. Only the id is read; the
 * body is never stored.
 */
function holdResponseUntilWritten(
  res: Response,
  buffer: AuditBuffer,
  flush: () => Promise<void>,
) {
  const json = res.json.bind(res) as (body: unknown) => Response;
  res.json = (body: unknown): Response => {
    const id = (body as { data?: { id?: unknown } } | null)?.data?.id;
    if (typeof id === 'string') buffer.createdId = id;
    if (res.statusCode >= 400) return json(body);
    void flush().finally(() => json(body));
    return res;
  };
}
