import { Injectable } from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  RefundStatus,
  UserRole,
} from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

export const UNKNOWN = '(unknown)';

export interface ReportFilter {
  source?: string;
  campaign?: string;
}

/** A Dhaka calendar day for a UTC timestamp column (UTC+6, no DST). */
const day = (col: Prisma.Sql) =>
  Prisma.sql`to_char(${col} + interval '6 hours', 'YYYY-MM-DD')`;

const OFF = Prisma.sql`(${OrderStatus.CANCELLED}::"OrderStatus", ${OrderStatus.REJECTED}::"OrderStatus")`;

/** Source/campaign filter on orders aliased `o`. */
function orderFilter(f: ReportFilter): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (f.source === UNKNOWN) parts.push(Prisma.sql`o."trafficSource" IS NULL`);
  else if (f.source) parts.push(Prisma.sql`o."trafficSource" = ${f.source}`);
  if (f.campaign) parts.push(Prisma.sql`o."trafficCampaign" = ${f.campaign}`);
  return parts.length
    ? Prisma.sql`AND ${Prisma.join(parts, ' AND ')}`
    : Prisma.empty;
}

/** The same filter on analytics events aliased `e`. */
function eventFilter(f: ReportFilter): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (f.source === UNKNOWN) parts.push(Prisma.sql`e."source" IS NULL`);
  else if (f.source) parts.push(Prisma.sql`e."source" = ${f.source}`);
  if (f.campaign) parts.push(Prisma.sql`e."campaign" = ${f.campaign}`);
  return parts.length
    ? Prisma.sql`AND ${Prisma.join(parts, ' AND ')}`
    : Prisma.empty;
}

type Dec = Prisma.Decimal | null;

@Injectable()
export class ReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Orders placed per Dhaka day. */
  placedByDay(start: Date, end: Date, f: ReportFilter) {
    return this.prisma.$queryRaw<
      { day: string; orders: bigint; cancelled: bigint; value: Dec }[]
    >`
      SELECT ${day(Prisma.sql`o."placedAt"`)} AS day,
             count(*) AS orders,
             count(*) FILTER (WHERE o."status" IN ${OFF}) AS cancelled,
             sum(o."total") FILTER (WHERE o."status" NOT IN ${OFF}) AS value
      FROM "orders" o
      WHERE o."placedAt" >= ${start} AND o."placedAt" < ${end} ${orderFilter(f)}
      GROUP BY 1`;
  }

  /** Money received per Dhaka day: payments recorded as paid. */
  paidByDay(start: Date, end: Date, f: ReportFilter) {
    return this.prisma.$queryRaw<
      { day: string; amount: Dec; orders: bigint }[]
    >`
      SELECT ${day(Prisma.sql`pm."createdAt"`)} AS day,
             sum(pm."amount") AS amount,
             count(DISTINCT pm."orderId") AS orders
      FROM "payments" pm JOIN "orders" o ON o."id" = pm."orderId"
      WHERE pm."status" = ${PaymentStatus.PAID}::"PaymentStatus"
        AND pm."createdAt" >= ${start} AND pm."createdAt" < ${end} ${orderFilter(f)}
      GROUP BY 1`;
  }

  /** Refunds completed per Dhaka day. */
  refundsByDay(start: Date, end: Date, f: ReportFilter) {
    return this.prisma.$queryRaw<{ day: string; amount: Dec }[]>`
      SELECT ${day(Prisma.sql`rf."completedAt"`)} AS day, sum(rf."amount") AS amount
      FROM "refunds" rf JOIN "orders" o ON o."id" = rf."orderId"
      WHERE rf."status" = ${RefundStatus.COMPLETED}::"RefundStatus"
        AND rf."completedAt" >= ${start} AND rf."completedAt" < ${end} ${orderFilter(f)}
      GROUP BY 1`;
  }

  /** Orders whose first "delivered" falls in the range, per Dhaka day. */
  deliveredByDay(start: Date, end: Date, f: ReportFilter) {
    return this.prisma.$queryRaw<{ day: string; orders: bigint }[]>`
      SELECT ${day(Prisma.sql`d.at`)} AS day, count(*) AS orders
      FROM (
        SELECT ev."orderId", min(ev."createdAt") AS at
        FROM "order_events" ev
        WHERE ev."toStatus" = ${OrderStatus.DELIVERED}::"OrderStatus"
        GROUP BY ev."orderId"
      ) d JOIN "orders" o ON o."id" = d."orderId"
      WHERE d.at >= ${start} AND d.at < ${end} ${orderFilter(f)}
      GROUP BY 1`;
  }

  newCustomers(start: Date, end: Date) {
    return this.prisma.user.count({
      where: {
        role: UserRole.CUSTOMER,
        isGuest: false,
        createdAt: { gte: start, lt: end },
      },
    });
  }

  /** Browser steps of the funnel: distinct visitors per step. */
  async funnelVisitors(start: Date, end: Date, f: ReportFilter) {
    const [row] = await this.prisma.$queryRaw<
      {
        visitors: bigint;
        viewed: bigint;
        carted: bigint;
        checkout: bigint;
      }[]
    >`
      SELECT
        count(DISTINCT e."visitorKey") FILTER (WHERE e."name" = 'page_view') AS visitors,
        count(DISTINCT e."visitorKey") FILTER (WHERE e."name" = 'view_item') AS viewed,
        count(DISTINCT e."visitorKey") FILTER (WHERE e."name" = 'add_to_cart') AS carted,
        count(DISTINCT e."visitorKey") FILTER (WHERE e."name" = 'begin_checkout') AS checkout
      FROM "analytics_events" e
      WHERE e."occurredAt" >= ${start} AND e."occurredAt" < ${end} ${eventFilter(f)}`;
    return row;
  }

  /** Order steps of the funnel: placed in range, and of those paid / delivered so far. */
  async funnelOrders(start: Date, end: Date, f: ReportFilter) {
    const [row] = await this.prisma.$queryRaw<
      { placed: bigint; paid: bigint; delivered: bigint }[]
    >`
      SELECT
        count(*) AS placed,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM "payments" pm
          WHERE pm."orderId" = o."id" AND pm."status" = ${PaymentStatus.PAID}::"PaymentStatus"
        )) AS paid,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM "order_events" ev
          WHERE ev."orderId" = o."id" AND ev."toStatus" = ${OrderStatus.DELIVERED}::"OrderStatus"
        )) AS delivered
      FROM "orders" o
      WHERE o."placedAt" >= ${start} AND o."placedAt" < ${end} ${orderFilter(f)}`;
    return row;
  }

  /** Products in orders placed in the range (not cancelled or refused). */
  topProducts(start: Date, end: Date, f: ReportFilter, limit: number) {
    return this.prisma.$queryRaw<
      {
        productId: string;
        name: string;
        units: bigint;
        value: Dec;
        orders: bigint;
      }[]
    >`
      SELECT i."productId", max(i."productName") AS name,
             sum(i."quantity") AS units, sum(i."lineTotal") AS value,
             count(DISTINCT i."orderId") AS orders
      FROM "order_items" i JOIN "orders" o ON o."id" = i."orderId"
      WHERE o."placedAt" >= ${start} AND o."placedAt" < ${end}
        AND o."status" NOT IN ${OFF} ${orderFilter(f)}
      GROUP BY i."productId"
      ORDER BY units DESC, value DESC, i."productId"
      LIMIT ${limit}`;
  }

  /** Orders placed and money received, by last-touch source and medium. */
  bySource(start: Date, end: Date, f: ReportFilter) {
    return this.prisma.$queryRaw<
      {
        source: string | null;
        medium: string | null;
        orders: bigint;
        value: Dec;
        received: Dec;
      }[]
    >`
      SELECT x.source, x.medium,
             sum(x.orders) AS orders, sum(x.value) AS value, sum(x.received) AS received
      FROM (
        SELECT o."trafficSource" AS source, o."trafficMedium" AS medium, 1 AS orders,
               CASE WHEN o."status" NOT IN ${OFF} THEN o."total" END AS value,
               NULL::numeric AS received
        FROM "orders" o
        WHERE o."placedAt" >= ${start} AND o."placedAt" < ${end} ${orderFilter(f)}
        UNION ALL
        SELECT o."trafficSource", o."trafficMedium", 0, NULL, pm."amount"
        FROM "payments" pm JOIN "orders" o ON o."id" = pm."orderId"
        WHERE pm."status" = ${PaymentStatus.PAID}::"PaymentStatus"
          AND pm."createdAt" >= ${start} AND pm."createdAt" < ${end} ${orderFilter(f)}
        UNION ALL
        SELECT o."trafficSource", o."trafficMedium", 0, NULL, -rf."amount"
        FROM "refunds" rf JOIN "orders" o ON o."id" = rf."orderId"
        WHERE rf."status" = ${RefundStatus.COMPLETED}::"RefundStatus"
          AND rf."completedAt" >= ${start} AND rf."completedAt" < ${end} ${orderFilter(f)}
      ) x
      GROUP BY x.source, x.medium
      ORDER BY orders DESC, x.source NULLS LAST, x.medium NULLS LAST`;
  }

  /** Sources and campaigns seen in the range, for the filter menus. */
  async choices(start: Date, end: Date) {
    const rows = await this.prisma.$queryRaw<{ kind: string; value: string }[]>`
      SELECT DISTINCT 'source' AS kind, o."trafficSource" AS value FROM "orders" o
        WHERE o."placedAt" >= ${start} AND o."placedAt" < ${end} AND o."trafficSource" IS NOT NULL
      UNION
      SELECT DISTINCT 'source', e."source" FROM "analytics_events" e
        WHERE e."occurredAt" >= ${start} AND e."occurredAt" < ${end} AND e."source" IS NOT NULL
      UNION
      SELECT DISTINCT 'campaign', o."trafficCampaign" FROM "orders" o
        WHERE o."placedAt" >= ${start} AND o."placedAt" < ${end} AND o."trafficCampaign" IS NOT NULL
      UNION
      SELECT DISTINCT 'campaign', e."campaign" FROM "analytics_events" e
        WHERE e."occurredAt" >= ${start} AND e."occurredAt" < ${end} AND e."campaign" IS NOT NULL
      ORDER BY 1, 2
      LIMIT 200`;
    return {
      sources: rows.filter((r) => r.kind === 'source').map((r) => r.value),
      campaigns: rows.filter((r) => r.kind === 'campaign').map((r) => r.value),
    };
  }
}
