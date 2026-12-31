import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, Prisma } from 'src/generated/prisma';
import { errorMessage } from 'src/common/errors';
import { AuditRepository, type AuditListFilter } from './audit.repository';
import { AuditRequestContext, type AuditEvent } from './audit-context';
import { auditJson } from './audit-values';

/** Where an entry came from, when a request made it. */
export interface AuditOrigin {
  userId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  route: string | null;
}

const SYSTEM_ORIGIN: AuditOrigin = {
  userId: null,
  ipAddress: null,
  userAgent: null,
  route: null,
};

/**
 * Writes and reads the shop's audit log (Module 19).
 *
 * `record` is what services call. Inside a request it adds the event to the
 * request's buffer, which `AuditInterceptor` writes once the request has
 * succeeded and drops if it failed. Outside one — a scheduler expiring an
 * order, a sweep completing a refund — it writes at once, as the system.
 *
 * **A failed write is logged and swallowed**, as the platform's is. The change
 * it describes has already happened: answering the admin with an error would
 * invite them to do it again.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly repository: AuditRepository) {}

  async record(
    event: AuditEvent,
    options: {
      evenIfRequestFails?: boolean;
      /**
       * Who and where, for an entry written outside a buffered (mutating)
       * request: a GET that hands personal data out, such as an export.
       */
      origin?: AuditOrigin;
    } = {},
  ): Promise<void> {
    const buffer = AuditRequestContext.current();
    if (buffer && !options.evenIfRequestFails) {
      buffer.events.push(event);
      return;
    }
    if (options.origin) return this.write([event], options.origin);
    // A security event the request then refuses — a stolen sign-in token
    // presented again — is the one most worth keeping, so it is written now,
    // with the request's origin, whatever the request goes on to answer.
    await this.write([event], buffer?.origin ?? SYSTEM_ORIGIN);
  }

  /**
   * Writes an event now, even though the request is refused, unless one with
   * the same entity and action was written within `withinMs`. For security
   * events whose volume someone else controls — failed sign-ins — so a burst
   * leaves one entry, not thousands. A failed check writes nothing rather
   * than risk the burst.
   */
  async recordAtMostEvery(event: AuditEvent, withinMs: number): Promise<void> {
    if (!event.entityId) return;
    try {
      const recent = await this.repository.existsSince({
        entityType: event.entityType,
        entityId: event.entityId,
        action: event.action,
        since: new Date(Date.now() - withinMs),
      });
      if (recent) return;
    } catch (error) {
      this.logger.error(`Audit look-up failed: ${errorMessage(error)}`);
      return;
    }
    await this.record(event, { evenIfRequestFails: true });
  }

  /** Writes events now. The interceptor's, and `record`'s outside a request. */
  async write(events: AuditEvent[], origin: AuditOrigin): Promise<void> {
    if (events.length === 0) return;
    try {
      await this.repository.createMany(
        events.map((event) => ({
          userId: event.userId === undefined ? origin.userId : event.userId,
          entityType: event.entityType.slice(0, 80),
          entityId: event.entityId?.slice(0, 120) ?? null,
          action: event.action,
          summary: event.summary.slice(0, 500),
          route: origin.route,
          oldValues: jsonOrNull(auditJson(event.oldValues)),
          newValues: jsonOrNull(auditJson(event.newValues)),
          ipAddress: origin.ipAddress,
          userAgent: origin.userAgent,
        })),
      );
    } catch (error) {
      this.logger.error(
        `${events.length} audit entr${events.length === 1 ? 'y' : 'ies'} (${events
          .map((e) => `${e.action} ${e.entityType}`)
          .join(', ')}) not written: ${errorMessage(error)}`,
      );
    }
  }

  async list(
    filter: Omit<AuditListFilter, 'skip' | 'take'>,
    page: number,
    pageSize: number,
  ) {
    const { data, total } = await this.repository.list({
      ...filter,
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return {
      data,
      meta: {
        pageNumber: page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
        totalCount: total,
      },
    };
  }

  /** What the console's filters offer: kinds of record, people, actions. */
  async facets() {
    const [entityTypes, actors] = await Promise.all([
      this.repository.entityTypes(),
      this.repository.actors(),
    ]);
    return { entityTypes, actors, actions: Object.values(AuditAction) };
  }

  /** The retention sweep's: entries older than `cutoff`. */
  purgeBefore(cutoff: Date) {
    return this.repository.purgeBefore(cutoff);
  }
}

const jsonOrNull = (value: Record<string, unknown> | null) =>
  value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);
