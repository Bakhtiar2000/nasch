import { Injectable } from '@nestjs/common';
import { AuditAction, Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const actor = {
  user: { select: { id: true, fullName: true, email: true, role: true } },
} satisfies Prisma.AuditLogInclude;

export interface AuditListFilter {
  skip: number;
  take: number;
  entityType?: string;
  entityId?: string;
  userId?: string;
  action?: AuditAction;
  from?: Date;
  to?: Date;
  searchTerm?: string;
}

/**
 * The shop's audit log (Module 19). Every query is scoped to the request's
 * shop by the tenant extension. There is no update and no single-row delete
 * here, and the table refuses both by trigger; `purgeBefore` is the retention
 * sweep's, and only works inside the transaction that lifts the trigger.
 */
@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  createMany(data: Prisma.AuditLogCreateManyInput[]) {
    return this.prisma.auditLog.createMany({ data });
  }

  /** Whether an entry like this was written since `since`. */
  async existsSince(filter: {
    entityType: string;
    entityId: string;
    action: AuditAction;
    since: Date;
  }) {
    const row = await this.prisma.auditLog.findFirst({
      where: {
        entityType: filter.entityType,
        entityId: filter.entityId,
        action: filter.action,
        createdAt: { gte: filter.since },
      },
      select: { id: true },
    });
    return row !== null;
  }

  async list(filter: AuditListFilter) {
    const where: Prisma.AuditLogWhereInput = {};
    if (filter.entityType) where.entityType = filter.entityType;
    if (filter.entityId) where.entityId = filter.entityId;
    if (filter.userId) where.userId = filter.userId;
    if (filter.action) where.action = filter.action;
    if (filter.from || filter.to) {
      where.createdAt = {
        ...(filter.from ? { gte: filter.from } : {}),
        ...(filter.to ? { lt: filter.to } : {}),
      };
    }
    if (filter.searchTerm) {
      where.OR = [
        { summary: { contains: filter.searchTerm, mode: 'insensitive' } },
        { route: { contains: filter.searchTerm, mode: 'insensitive' } },
        { entityId: filter.searchTerm },
      ];
    }
    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip: filter.skip,
        take: filter.take,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: actor,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { data, total };
  }

  /** Which kinds of record the log mentions, for the console's filter. */
  async entityTypes() {
    const rows = await this.prisma.auditLog.groupBy({
      by: ['entityType'],
      orderBy: { entityType: 'asc' },
    });
    return rows.map((row) => row.entityType);
  }

  /** The people who appear in the log, for the console's filter. */
  async actors() {
    const rows = await this.prisma.auditLog.groupBy({
      by: ['userId'],
      where: { userId: { not: null } },
    });
    const ids = rows.map((row) => row.userId!).filter(Boolean);
    if (ids.length === 0) return [];
    return this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, fullName: true, email: true, role: true },
      orderBy: { fullName: 'asc' },
    });
  }

  /**
   * Deletes this shop's entries older than `cutoff`. The trigger refuses any
   * DELETE on the table unless the transaction has set `nasch.audit_purge`,
   * which this does for its own transaction only (`set_config(…, true)` is
   * `SET LOCAL`).
   */
  async purgeBefore(cutoff: Date) {
    const [, result] = await this.prisma.$transaction([
      this.prisma
        .$executeRaw`SELECT set_config('nasch.audit_purge', 'on', true)`,
      this.prisma.auditLog.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    ]);
    return result.count;
  }
}
