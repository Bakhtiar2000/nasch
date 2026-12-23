import { Injectable } from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  RefundStatus,
  ReturnReason,
  ReturnStatus,
  UserRole,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';
import type { SegmentCutoffs, SegmentKey } from './segment-rules';

export type CustomerSort = 'joined' | 'spent' | 'lastOrder' | 'orders';

export interface CustomerFilter {
  q?: string;
  segment?: SegmentKey;
  tagId?: string;
  userId?: string;
}

export interface CustomerRow {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  createdAt: Date;
  orders: bigint;
  lastOrderAt: Date | null;
  spent: Prisma.Decimal;
  seg_new: boolean;
  seg_returning: boolean;
  seg_frequent: boolean;
  seg_high_value: boolean;
  seg_at_risk: boolean;
  seg_inactive: boolean;
  seg_abandoned_cart: boolean;
  seg_failed_delivery: boolean;
}

/** Fixed identifiers only: user input picks a key, never SQL text. */
const SEGMENT_COLUMN: Record<SegmentKey, Prisma.Sql> = {
  new: Prisma.raw('seg_new'),
  returning: Prisma.raw('seg_returning'),
  frequent: Prisma.raw('seg_frequent'),
  high_value: Prisma.raw('seg_high_value'),
  at_risk: Prisma.raw('seg_at_risk'),
  inactive: Prisma.raw('seg_inactive'),
  abandoned_cart: Prisma.raw('seg_abandoned_cart'),
  failed_delivery: Prisma.raw('seg_failed_delivery'),
};

const ORDER_BY: Record<CustomerSort, Prisma.Sql> = {
  joined: Prisma.raw('"createdAt" DESC, id'),
  spent: Prisma.raw('spent DESC, "createdAt" DESC, id'),
  lastOrder: Prisma.raw('"lastOrderAt" DESC NULLS LAST, id'),
  orders: Prisma.raw('orders DESC, "createdAt" DESC, id'),
};

const NOT_COUNTED = Prisma.sql`(${OrderStatus.CANCELLED}::"OrderStatus", ${OrderStatus.REJECTED}::"OrderStatus")`;

@Injectable()
export class CustomerRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registered customers (never guest rows or staff) with their order
   * figures and one boolean per segment. Every segment rule is here.
   */
  private segmented(c: SegmentCutoffs, f: CustomerFilter) {
    const where: Prisma.Sql[] = [
      Prisma.sql`u."role" = ${UserRole.CUSTOMER}::"UserRole"`,
      Prisma.sql`u."isGuest" = false`,
    ];
    if (f.userId) where.push(Prisma.sql`u."id" = ${f.userId}`);
    if (f.q) {
      const like = `%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
      where.push(
        Prisma.sql`(u."fullName" ILIKE ${like} OR u."email" ILIKE ${like} OR u."phone" ILIKE ${like})`,
      );
    }
    if (f.tagId)
      where.push(
        Prisma.sql`EXISTS (SELECT 1 FROM "customer_tag_assignments" ta WHERE ta."userId" = u."id" AND ta."tagId" = ${f.tagId})`,
      );
    return Prisma.sql`
      WITH c AS (
        SELECT u."id", u."fullName", u."email", u."phone", u."status"::text AS status,
               u."createdAt",
               coalesce(o.orders, 0) AS orders,
               coalesce(o.recent, 0) AS recent,
               o."lastOrderAt",
               coalesce(p.paid, 0) - coalesce(r.refunded, 0) AS spent,
               EXISTS (
                 SELECT 1 FROM "carts" ct
                 WHERE ct."userId" = u."id"
                   AND ct."updatedAt" <= ${c.abandonedBefore}
                   AND EXISTS (SELECT 1 FROM "cart_items" ci WHERE ci."cartId" = ct."id")
                   AND NOT EXISTS (
                     SELECT 1 FROM "orders" ao
                     WHERE ao."userId" = u."id" AND ao."placedAt" > ct."updatedAt")
               ) AS abandoned,
               EXISTS (
                 SELECT 1 FROM "return_requests" rr
                 JOIN "orders" fo ON fo."id" = rr."orderId"
                 WHERE fo."userId" = u."id"
                   AND rr."reason" = ${ReturnReason.DELIVERY_FAILED}::"ReturnReason"
                   AND rr."status" <> ${ReturnStatus.REJECTED}::"ReturnStatus"
               ) AS failed
        FROM "users" u
        LEFT JOIN LATERAL (
          SELECT count(*) AS orders,
                 count(*) FILTER (WHERE x."placedAt" >= ${c.frequentFrom}) AS recent,
                 max(x."placedAt") AS "lastOrderAt"
          FROM "orders" x
          WHERE x."userId" = u."id" AND x."status" NOT IN ${NOT_COUNTED}
        ) o ON true
        LEFT JOIN LATERAL (
          SELECT sum(pm."amount") AS paid
          FROM "payments" pm JOIN "orders" po ON po."id" = pm."orderId"
          WHERE po."userId" = u."id" AND pm."status" = ${PaymentStatus.PAID}::"PaymentStatus"
        ) p ON true
        LEFT JOIN LATERAL (
          SELECT sum(rf."amount") AS refunded
          FROM "refunds" rf JOIN "orders" ro ON ro."id" = rf."orderId"
          WHERE ro."userId" = u."id" AND rf."status" = ${RefundStatus.COMPLETED}::"RefundStatus"
        ) r ON true
        WHERE ${Prisma.join(where, ' AND ')}
      ),
      s AS (
        SELECT c.*,
          (c."createdAt" >= ${c.newFrom}) AS seg_new,
          (c.orders >= 2) AS seg_returning,
          (c.recent >= ${c.frequentMinOrders}) AS seg_frequent,
          (c.spent > 0 AND c.spent >= ${c.highValueMinSpend}) AS seg_high_value,
          (c.orders >= 2 AND c."lastOrderAt" < ${c.atRiskBefore}
             AND c."lastOrderAt" >= ${c.inactiveBefore}) AS seg_at_risk,
          (CASE WHEN c.orders > 0 THEN c."lastOrderAt" < ${c.inactiveBefore}
                ELSE c."createdAt" < ${c.inactiveBefore} END) AS seg_inactive,
          c.abandoned AS seg_abandoned_cart,
          c.failed AS seg_failed_delivery
        FROM c
      )`;
  }

  async list(
    c: SegmentCutoffs,
    f: CustomerFilter,
    sort: CustomerSort,
    skip: number,
    take: number,
  ) {
    const seg = f.segment
      ? Prisma.sql`WHERE ${SEGMENT_COLUMN[f.segment]}`
      : Prisma.empty;
    const rows = await this.prisma.$queryRaw<
      (CustomerRow & { total: bigint })[]
    >`${this.segmented(c, f)}
      SELECT s.*, count(*) OVER () AS total FROM s ${seg}
      ORDER BY ${ORDER_BY[sort]}
      OFFSET ${skip} LIMIT ${take}`;
    return rows;
  }

  async one(c: SegmentCutoffs, userId: string) {
    const [row] = await this.prisma.$queryRaw<CustomerRow[]>`${this.segmented(
      c,
      { userId },
    )} SELECT * FROM s`;
    return row ?? null;
  }

  /** Every customer matching the filter, for the CSV export. */
  all(c: SegmentCutoffs, f: CustomerFilter, limit: number) {
    const seg = f.segment
      ? Prisma.sql`WHERE ${SEGMENT_COLUMN[f.segment]}`
      : Prisma.empty;
    return this.prisma.$queryRaw<CustomerRow[]>`${this.segmented(c, f)}
      SELECT * FROM s ${seg} ORDER BY "createdAt" DESC, id LIMIT ${limit}`;
  }

  async counts(c: SegmentCutoffs) {
    const [row] = await this.prisma.$queryRaw<
      Record<string, bigint>[]
    >`${this.segmented(c, {})}
      SELECT count(*) AS "all",
        count(*) FILTER (WHERE seg_new) AS "new",
        count(*) FILTER (WHERE seg_returning) AS returning,
        count(*) FILTER (WHERE seg_frequent) AS frequent,
        count(*) FILTER (WHERE seg_high_value) AS high_value,
        count(*) FILTER (WHERE seg_at_risk) AS at_risk,
        count(*) FILTER (WHERE seg_inactive) AS inactive,
        count(*) FILTER (WHERE seg_abandoned_cart) AS abandoned_cart,
        count(*) FILTER (WHERE seg_failed_delivery) AS failed_delivery
      FROM s`;
    return Object.fromEntries(
      Object.entries(row ?? {}).map(([k, v]) => [k, Number(v)]),
    );
  }

  // ---- detail ------------------------------------------------------------

  profile(id: string) {
    return this.prisma.user.findFirst({
      where: { id, role: UserRole.CUSTOMER, isGuest: false },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        locale: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        lastActiveAt: true,
        createdAt: true,
        _count: { select: { addresses: true, reviews: true, wishlist: true } },
      },
    });
  }

  recentOrders(userId: string, take: number) {
    return this.prisma.order.findMany({
      where: { userId },
      orderBy: { placedAt: 'desc' },
      take,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        total: true,
        currency: true,
        placedAt: true,
      },
    });
  }

  // ---- tags --------------------------------------------------------------

  tagsOf(userIds: string[]) {
    return this.prisma.customerTagAssignment.findMany({
      where: { userId: { in: userIds } },
      orderBy: { tag: { key: 'asc' } },
      select: { userId: true, tag: { select: { id: true, name: true } } },
    });
  }

  tags() {
    return this.prisma.customerTag.findMany({
      orderBy: { key: 'asc' },
      select: {
        id: true,
        name: true,
        _count: { select: { assignments: true } },
      },
    });
  }

  tag(id: string) {
    return this.prisma.customerTag.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
  }

  /** Null when the name is taken (unique key), so no read-then-write race. */
  async createTag(name: string, key: string, createdBy: string) {
    const r = await this.prisma.customerTag.createMany({
      data: [{ name, key, createdBy }],
      skipDuplicates: true,
    });
    if (r.count !== 1) return null;
    return this.prisma.customerTag.findUnique({
      where: { key },
      select: { id: true, name: true },
    });
  }

  async deleteTag(id: string) {
    const r = await this.prisma.customerTag.deleteMany({ where: { id } });
    return r.count === 1;
  }

  isCustomer(id: string) {
    return this.prisma.user
      .count({ where: { id, role: UserRole.CUSTOMER, isGuest: false } })
      .then((n) => n === 1);
  }

  async assign(userId: string, tagId: string, assignedBy: string) {
    await this.prisma.customerTagAssignment.createMany({
      data: [{ userId, tagId, assignedBy }],
      skipDuplicates: true,
    });
  }

  async unassign(userId: string, tagId: string) {
    await this.prisma.customerTagAssignment.deleteMany({
      where: { userId, tagId },
    });
  }
}
