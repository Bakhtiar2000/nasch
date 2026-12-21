import { AsyncLocalStorage } from 'node:async_hooks';
import { SetMetadata } from '@nestjs/common';
import type { AuditAction } from 'src/generated/prisma';

/** One thing that happened, as a service describes it. */
export interface AuditEvent {
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  /** One line a person can read: "Order 1043: PENDING → CONFIRMED". */
  summary: string;
  /** Only the fields that changed. Never a password, token or hash. */
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  /**
   * Who acted, when it is not the request's signed-in user: a sign-in or
   * sign-out (no `AuthGuard` has run), or null for the system.
   */
  userId?: string | null;
}

/**
 * What one request has said happened, held until it succeeds (Module 19).
 *
 * A service records an event mid-request, often inside a transaction that may
 * still roll back, or before a later step throws. Writing it then would log a
 * change that never happened, which is worse than no entry: the log is what
 * someone reads when the data is wrong. So `AuditInterceptor` opens one of
 * these per mutating request, services add to it, and it is written only once
 * the handler has answered with a success — and discarded otherwise.
 */
export interface AuditBuffer {
  events: AuditEvent[];
  /** Who made the request and from where; set when the buffer opens. */
  origin: {
    userId: string | null;
    ipAddress: string | null;
    userAgent: string | null;
    route: string | null;
  };
  /** `data.id` of the response, for a create whose id the route did not have. */
  createdId: string | null;
}

const storage = new AsyncLocalStorage<AuditBuffer>();

export const AuditRequestContext = {
  run<T>(buffer: AuditBuffer, fn: () => T): T {
    return storage.run(buffer, fn);
  },
  current(): AuditBuffer | undefined {
    return storage.getStore();
  },
};

export const SKIP_AUDIT = 'nasch:skip-audit';

/**
 * A POST that changes nothing — a preview, a quote, a test — and so is not
 * worth an entry of its own. Events a service records explicitly are still
 * written.
 */
export const SkipAudit = () => SetMetadata(SKIP_AUDIT, true);
