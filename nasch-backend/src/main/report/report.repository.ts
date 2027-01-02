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
import { RISK_LEVELS } from 'src/main/order/order-risk';
import { WARM, type InterestLevel, type Person } from './visitor-interest';
import { PrismaService } from 'src/prisma/prisma.service';
import { COCO_EVENTS, type CocoRow } from './coco-report';

export const UNKNOWN = '(unknown)';

const RISK_HIGH = RISK_LEVELS.find((l) => l.level === 'HIGH')!.from;
const RISK_MEDIUM = RISK_LEVELS.find((l) => l.level === 'MEDIUM')!.from;

export interface VitalRow {
  route: string;
  metric: string;
  samples: number;
  p75: number;
  good: number;
  poor: number;
}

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

export interface VisitorFilter {
  level?: InterestLevel;
  identified?: boolean;
  productId?: string;
  q?: string;
  person?: Person;
}

export type InterestSort = 'viewers' | 'notBought' | 'basket';

export interface VisitorRow {
  personId: string;
  userId: string | null;
  orderId: string | null;
  browsers: number;
  sessions: number;
  pageViews: number;
  productsViewed: number;
  wishlistAdds: number;
  basketAdds: number;
  checkouts: number;
  orders: number;
  engagedSeconds: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  source: string | null;
  returning: boolean;
  level: InterestLevel;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  isGuest: boolean | null;
  guestName: string | null;
  guestPhone: string | null;
  total: bigint;
}

/** A search term for ILIKE: its own % and _ are literal. */
const contains = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Who an event's browser belongs to (D-114), for grouping: the account, else
 * the guest's phone from the linked order (so a guest's orders from two
 * browsers are one person), else the browser itself. Internal only: the
 * phone never leaves the query, the API gets `personId`.
 */
const PERSON = Prisma.sql`COALESCE('u_' || v."userId", 'g_' || go."customerPhone", 'v_' || e."visitorKey")`;
const LINKS = Prisma.sql`
  LEFT JOIN "analytics_visitors" v ON v."visitorKey" = e."visitorKey"
  LEFT JOIN "orders" go ON go."id" = v."orderId"`;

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

  /**
   * Delivery outcomes (M-62, D-95) of the orders that left in the range,
   * grouped by district, risk band, first/repeat customer, payment method and
   * outcome. "Left" = the first move to shipped, out for delivery or
   * delivered; failed = a failed-delivery return that was not rejected.
   */
  /** Coco's greeting events in [start, end), by stage and event (D-117). */
  async cocoEvents(start: Date, end: Date): Promise<CocoRow[]> {
    const rows = await this.prisma.analyticsEvent.groupBy({
      by: ['listName', 'name'],
      where: {
        name: { in: [...COCO_EVENTS] },
        occurredAt: { gte: start, lt: end },
      },
      _count: { _all: true },
    });
    return rows.map((r) => ({
      stage: r.listName,
      name: r.name as CocoRow['name'],
      count: r._count._all,
    }));
  }

  deliveryOutcomes(start: Date, end: Date, f: ReportFilter) {
    const LEFT = Prisma.sql`(${OrderStatus.SHIPPED}::"OrderStatus", ${OrderStatus.OUT_FOR_DELIVERY}::"OrderStatus", ${OrderStatus.DELIVERED}::"OrderStatus")`;
    return this.prisma.$queryRaw<
      {
        district: string;
        risk: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
        repeat: boolean;
        method: string;
        outcome: 'DELIVERED' | 'FAILED' | 'OPEN';
        orders: bigint;
        value: Dec;
      }[]
    >`
      SELECT di."name" AS district,
             CASE WHEN o."riskScore" IS NULL THEN 'NONE'
                  WHEN o."riskScore" >= ${RISK_HIGH} THEN 'HIGH'
                  WHEN o."riskScore" >= ${RISK_MEDIUM} THEN 'MEDIUM'
                  ELSE 'LOW' END AS risk,
             EXISTS (
               SELECT 1 FROM "orders" p
               WHERE p."customerPhone" = o."customerPhone" AND p."placedAt" < o."placedAt"
             ) AS repeat,
             o."paymentMethod"::text AS method,
             CASE WHEN EXISTS (
                    SELECT 1 FROM "return_requests" rr
                    WHERE rr."orderId" = o."id"
                      AND rr."reason" = ${ReturnReason.DELIVERY_FAILED}::"ReturnReason"
                      AND rr."status" <> ${ReturnStatus.REJECTED}::"ReturnStatus"
                  ) THEN 'FAILED'
                  WHEN EXISTS (
                    SELECT 1 FROM "order_events" de
                    WHERE de."orderId" = o."id"
                      AND de."toStatus" = ${OrderStatus.DELIVERED}::"OrderStatus"
                  ) THEN 'DELIVERED'
                  ELSE 'OPEN' END AS outcome,
             count(*) AS orders,
             sum(o."total") AS value
      FROM (
        SELECT ev."orderId", min(ev."createdAt") AS at
        FROM "order_events" ev
        WHERE ev."toStatus" IN ${LEFT}
        GROUP BY ev."orderId"
      ) d
      JOIN "orders" o ON o."id" = d."orderId"
      JOIN "thanas" t ON t."id" = o."thanaId"
      JOIN "districts" di ON di."id" = t."districtId"
      WHERE d.at >= ${start} AND d.at < ${end} ${orderFilter(f)}
      GROUP BY 1, 2, 3, 4, 5`;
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

  /**
   * Page speed per kind of page and measure since `since` (D-86): the 75th
   * percentile (what Google judges a site by) and the share rated good and
   * poor. `route = null` asks for the whole shop at once.
   */
  async webVitals(
    since: Date,
    device: 'MOBILE' | 'DESKTOP' | undefined,
    byRoute: boolean,
  ): Promise<VitalRow[]> {
    const deviceSql = device
      ? Prisma.sql`AND device = ${device}::"WebVitalDevice"`
      : Prisma.empty;
    const route = byRoute ? Prisma.sql`route` : Prisma.sql`'*'`;
    const rows = await this.prisma.$queryRaw<
      {
        route: string;
        metric: string;
        samples: number;
        p75: number;
        good: number;
        poor: number;
      }[]
    >`
      SELECT ${route} AS route, metric::text AS metric,
        count(*)::int AS samples,
        percentile_cont(0.75) WITHIN GROUP (ORDER BY value)::float AS p75,
        avg((rating = 'GOOD')::int)::float AS good,
        avg((rating = 'POOR')::int)::float AS poor
      FROM web_vitals
      WHERE "createdAt" >= ${since} ${deviceSql}
      GROUP BY 1, 2
      ORDER BY 1, 2`;
    return rows;
  }

  /**
   * The people behind the visits in [start, end) (D-114), with what they did
   * and how interested that looks. `total` is the filtered row count.
   */
  visitors(
    start: Date,
    end: Date,
    f: VisitorFilter,
    skip: number,
    take: number,
  ) {
    const where: Prisma.Sql[] = [];
    if (f.level) where.push(Prisma.sql`s.level = ${f.level}`);
    if (f.identified)
      where.push(
        Prisma.sql`(s."userId" IS NOT NULL OR s."orderId" IS NOT NULL)`,
      );
    if (f.productId)
      where.push(Prisma.sql`s.person IN (
        SELECT person FROM ev WHERE name = 'view_item' AND "productId" = ${f.productId})`);
    if (f.q) {
      const like = contains(f.q);
      where.push(Prisma.sql`(u."fullName" ILIKE ${like} OR u."email" ILIKE ${like}
        OR u."phone" ILIKE ${like} OR g."customerName" ILIKE ${like} OR g."customerPhone" ILIKE ${like})`);
    }
    const p = f.person;
    if (p?.kind === 'account') where.push(Prisma.sql`s."userId" = ${p.userId}`);
    if (p?.kind === 'guest')
      where.push(Prisma.sql`s.person = (
        SELECT 'g_' || o."customerPhone" FROM "orders" o WHERE o."id" = ${p.orderId})`);
    if (p?.kind === 'browser')
      where.push(Prisma.sql`${p.visitorKey} = ANY(s.keys)`);
    const filter = where.length
      ? Prisma.sql`WHERE ${Prisma.join(where, ' AND ')}`
      : Prisma.empty;
    return this.prisma.$queryRaw<VisitorRow[]>`
      ${this.scored(start, end)}
      SELECT
        CASE WHEN s."userId" IS NOT NULL THEN 'u_' || s."userId"
             WHEN s."orderId" IS NOT NULL THEN 'o_' || s."orderId"
             ELSE 'v_' || s.keys[1] END AS "personId",
        s."userId", s."orderId", s.browsers, s.sessions, s."pageViews",
        s."productsViewed", s."wishlistAdds", s."basketAdds", s.checkouts,
        s.orders, s."engagedSeconds", s."firstSeenAt", s."lastSeenAt",
        s.source, s."returning", s.level,
        u."fullName", u."email", u."phone", u."isGuest",
        g."customerName" AS "guestName", g."customerPhone" AS "guestPhone",
        count(*) OVER () AS total
      FROM scored s
      LEFT JOIN "users" u ON u."id" = s."userId"
      LEFT JOIN "orders" g ON g."id" = s."orderId"
      ${filter}
      ORDER BY CASE s.level WHEN 'HOT' THEN 0 WHEN 'WARM' THEN 1 WHEN 'ORDERED' THEN 2 ELSE 3 END,
               s."lastSeenAt" DESC, 1
      OFFSET ${skip} LIMIT ${take}`;
  }

  /** Head counts for the visitor list: everyone in the period, unfiltered. */
  async visitorSummary(start: Date, end: Date) {
    const [row] = await this.prisma.$queryRaw<
      {
        visitors: number;
        identified: number;
        returning: number;
        hot: number;
        warm: number;
        ordered: number;
        browsing: number;
      }[]
    >`
      ${this.scored(start, end)}
      SELECT
        count(*)::int AS visitors,
        count(*) FILTER (WHERE "userId" IS NOT NULL OR "orderId" IS NOT NULL)::int AS identified,
        count(*) FILTER (WHERE "returning")::int AS "returning",
        count(*) FILTER (WHERE level = 'HOT')::int AS hot,
        count(*) FILTER (WHERE level = 'WARM')::int AS warm,
        count(*) FILTER (WHERE level = 'ORDERED')::int AS ordered,
        count(*) FILTER (WHERE level = 'BROWSING')::int AS browsing
      FROM scored`;
    return row;
  }

  /**
   * People in [start, end) with what they did (D-114): events grouped by
   * person, "returning" from any earlier event of any of their browsers, level
   * by the thresholds in `visitor-interest.ts`. Ends with the `scored` CTE.
   */
  private scored(start: Date, end: Date) {
    return Prisma.sql`
      WITH ev AS (
        SELECT e."visitorKey" AS vk, e."name", e."sessionKey", e."productId",
               e."occurredAt", e."engagedSeconds", e."source",
               v."userId", v."orderId", ${PERSON} AS person
        FROM "analytics_events" e ${LINKS}
        WHERE e."occurredAt" >= ${start} AND e."occurredAt" < ${end}
          AND e."visitorKey" IS NOT NULL
      ),
      earlier AS (
        SELECT DISTINCT ${PERSON} AS person
        FROM "analytics_events" e ${LINKS}
        WHERE e."occurredAt" < ${start} AND e."visitorKey" IN (
          SELECT vk FROM ev
          UNION
          SELECT v2."visitorKey" FROM "analytics_visitors" v2
          WHERE v2."userId" IN (SELECT "userId" FROM ev WHERE "userId" IS NOT NULL))
      ),
      people AS (
        SELECT person,
          max("userId") AS "userId",
          (array_agg("orderId" ORDER BY "occurredAt" DESC) FILTER (WHERE "orderId" IS NOT NULL))[1] AS "orderId",
          array_agg(DISTINCT vk) AS keys,
          count(DISTINCT vk)::int AS browsers,
          count(DISTINCT "sessionKey")::int AS sessions,
          count(*) FILTER (WHERE name = 'page_view')::int AS "pageViews",
          count(DISTINCT "productId") FILTER (WHERE name = 'view_item')::int AS "productsViewed",
          count(*) FILTER (WHERE name = 'add_to_wishlist')::int AS "wishlistAdds",
          count(*) FILTER (WHERE name = 'add_to_cart')::int AS "basketAdds",
          count(*) FILTER (WHERE name = 'begin_checkout')::int AS checkouts,
          count(*) FILTER (WHERE name = 'purchase')::int AS orders,
          coalesce(sum("engagedSeconds"), 0)::int AS "engagedSeconds",
          min("occurredAt") AS "firstSeenAt",
          max("occurredAt") AS "lastSeenAt",
          (array_agg(source ORDER BY "occurredAt" DESC) FILTER (WHERE source IS NOT NULL))[1] AS source
        FROM ev GROUP BY person
      ),
      scored AS (
        SELECT p.*, (p.person IN (SELECT person FROM earlier)) AS "returning",
          CASE
            WHEN p.orders > 0 THEN 'ORDERED'
            WHEN p.checkouts > 0 OR p."basketAdds" > 0 THEN 'HOT'
            WHEN p."productsViewed" >= ${WARM.products}
              OR p.sessions >= ${WARM.sessions}
              OR p."wishlistAdds" > 0
              OR p."engagedSeconds" >= ${WARM.seconds}
              OR p.person IN (SELECT person FROM earlier) THEN 'WARM'
            ELSE 'BROWSING'
          END AS level
        FROM people p
      )`;
  }

  /** Every browser that belongs to a person (D-114). */
  async visitorKeysOf(p: Person): Promise<string[]> {
    if (p.kind === 'browser') {
      // A named browser speaks for its owner's other browsers too.
      const link = await this.prisma.analyticsVisitor.findUnique({
        where: { visitorKey: p.visitorKey },
        select: { userId: true, orderId: true },
      });
      if (link?.userId)
        return this.visitorKeysOf({ kind: 'account', userId: link.userId });
      if (link?.orderId)
        return this.visitorKeysOf({ kind: 'guest', orderId: link.orderId });
      return [p.visitorKey];
    }
    if (p.kind === 'account') {
      const rows = await this.prisma.analyticsVisitor.findMany({
        where: { userId: p.userId },
        select: { visitorKey: true },
      });
      return rows.map((r) => r.visitorKey);
    }
    const rows = await this.prisma.$queryRaw<{ visitorKey: string }[]>`
      SELECT v."visitorKey" FROM "analytics_visitors" v
      JOIN "orders" o ON o."id" = v."orderId"
      WHERE o."customerPhone" = (SELECT "customerPhone" FROM "orders" WHERE "id" = ${p.orderId})`;
    return rows.map((r) => r.visitorKey);
  }

  /** What those browsers did in [start, end), newest first. */
  visitorTimeline(keys: string[], start: Date, end: Date, limit: number) {
    return this.prisma.$queryRaw<
      {
        name: string;
        occurredAt: Date;
        path: string | null;
        productId: string | null;
        productName: string | null;
        quantity: number | null;
        searchTerm: string | null;
        listName: string | null;
        scrollPercent: number | null;
        engagedSeconds: number | null;
        orderNumber: string | null;
        value: Dec;
        source: string | null;
        medium: string | null;
        campaign: string | null;
        sessionKey: string | null;
      }[]
    >`
      SELECT e."name", e."occurredAt", e."path", e."productId",
             t."name" AS "productName", e."quantity", e."searchTerm", e."listName",
             e."scrollPercent", e."engagedSeconds", o."orderNumber", e."value",
             e."source", e."medium", e."campaign", e."sessionKey"
      FROM "analytics_events" e
      LEFT JOIN "product_translations" t
        ON t."productId" = e."productId" AND t."locale" = 'en'
      LEFT JOIN "orders" o ON o."id" = e."orderId"
      WHERE e."visitorKey" = ANY(${keys}::text[])
        AND e."occurredAt" >= ${start} AND e."occurredAt" < ${end}
      ORDER BY e."occurredAt" DESC
      LIMIT ${limit}`;
  }

  /**
   * Interest per product (D-114): who looked, who put it in the basket, who
   * then bought it — all counted in browsers, so the rates compare like with
   * like — next to orders from every channel.
   */
  productInterest(
    start: Date,
    end: Date,
    f: ReportFilter,
    sort: InterestSort,
    limit: number,
  ) {
    const order =
      sort === 'notBought'
        ? Prisma.sql`(s.viewers - coalesce(b."viewerBuyers", 0)) DESC`
        : sort === 'basket'
          ? Prisma.sql`s."addedToBasket" DESC`
          : Prisma.sql`s.viewers DESC`;
    return this.prisma.$queryRaw<
      {
        productId: string;
        name: string;
        slug: string;
        views: number;
        viewers: number;
        wishlisted: number;
        addedToBasket: number;
        readMost: number;
        engagedSeconds: number;
        orders: number;
        units: number;
        viewerBuyers: number;
      }[]
    >`
      WITH ev AS (
        SELECT e."productId", e."name", e."visitorKey", e."scrollPercent", e."engagedSeconds"
        FROM "analytics_events" e
        WHERE e."occurredAt" >= ${start} AND e."occurredAt" < ${end}
          AND e."productId" IS NOT NULL
          AND e."name" IN ('view_item', 'add_to_wishlist', 'add_to_cart', 'scroll', 'user_engagement')
          ${eventFilter(f)}
      ),
      seen AS (
        SELECT "productId",
          count(*) FILTER (WHERE name = 'view_item')::int AS views,
          count(DISTINCT "visitorKey") FILTER (WHERE name = 'view_item')::int AS viewers,
          count(DISTINCT "visitorKey") FILTER (WHERE name = 'add_to_wishlist')::int AS wishlisted,
          count(DISTINCT "visitorKey") FILTER (WHERE name = 'add_to_cart')::int AS "addedToBasket",
          count(DISTINCT "visitorKey") FILTER (WHERE name = 'scroll' AND "scrollPercent" >= 75)::int AS "readMost",
          coalesce(sum("engagedSeconds") FILTER (WHERE name = 'user_engagement'), 0)::int AS "engagedSeconds"
        FROM ev GROUP BY 1
      ),
      bought AS (
        SELECT i."productId", count(DISTINCT o."id")::int AS orders,
               sum(i."quantity")::int AS units,
               count(DISTINCT o."visitorKey") FILTER (WHERE EXISTS (
                 SELECT 1 FROM ev
                 WHERE ev."productId" = i."productId" AND ev."name" = 'view_item'
                   AND ev."visitorKey" = o."visitorKey"))::int AS "viewerBuyers"
        FROM "order_items" i JOIN "orders" o ON o."id" = i."orderId"
        WHERE o."placedAt" >= ${start} AND o."placedAt" < ${end}
          AND o."status" NOT IN ${OFF} ${orderFilter(f)}
        GROUP BY 1
      )
      SELECT s."productId", coalesce(t."name", p."slug") AS name, p."slug",
             s.views, s.viewers, s.wishlisted, s."addedToBasket", s."readMost",
             s."engagedSeconds", coalesce(b.orders, 0) AS orders,
             coalesce(b.units, 0) AS units, coalesce(b."viewerBuyers", 0) AS "viewerBuyers"
      FROM seen s
      JOIN "products" p ON p."id" = s."productId"
      LEFT JOIN "product_translations" t ON t."productId" = p."id" AND t."locale" = 'en'
      LEFT JOIN bought b ON b."productId" = s."productId"
      WHERE s.views > 0
      ORDER BY ${order}, s.views DESC, name
      LIMIT ${limit}`;
  }
}
