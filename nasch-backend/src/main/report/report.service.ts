import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from 'src/generated/prisma';
import { toCsv } from 'src/utils/csv';
import { money, subtract, sum, ZERO, type Money } from 'src/utils/money';
import { DELIVERY_DEFINITIONS, rollUp } from './delivery-outcomes';
import type {
  InterestQueryDto,
  ReportQueryDto,
  ReportType,
  VisitorRangeDto,
  VisitorsQueryDto,
  WebVitalsQueryDto,
} from './report.dto';
import {
  INTEREST_DEFINITIONS,
  parsePerson,
  type Person,
} from './visitor-interest';
import type { WebVitalMetric } from 'src/generated/prisma';
import { rate as rateVital, THRESHOLDS } from 'src/main/analytics/web-vitals';
import {
  DEFINITIONS,
  rate,
  reportRange,
  type ReportRange,
} from './report-range';
import {
  ReportRepository,
  UNKNOWN,
  type InterestSort,
  type ReportFilter,
  type VisitorRow,
  type VitalRow,
} from './report.repository';
import { dhakaDate, dhakaDayStart } from 'src/common/dhaka-time';
import { COCO_DEFINITIONS, rollUpCoco } from './coco-report';
import { rawKeptFrom } from 'src/main/analytics/analytics-retention';

const TOP = 10;
/** Fewer samples than this and a percentile says little; the page says so. */
export const VITALS_MIN_SAMPLES = 20;
const EXPORT_ROWS = 500;
const INTEREST_ROWS = 50;
const VISITOR_PAGE = 25;
const TIMELINE_ROWS = 300;

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
const m = (v: Prisma.Decimal | null | undefined): Money =>
  v ? money(v) : ZERO;
const fixed = (v: Money) => v.toFixed(2);
/** A guest checkout's synthetic address is not an email anyone reads. */
const realEmail = (e: string | null) =>
  e && !e.endsWith('@guest.local') ? e : null;

type InterestRow = Awaited<
  ReturnType<ReportRepository['productInterest']>
>[number];

function interestRow(p: InterestRow) {
  return {
    productId: p.productId,
    name: p.name,
    slug: p.slug,
    views: p.views,
    viewers: p.viewers,
    wishlisted: p.wishlisted,
    addedToBasket: p.addedToBasket,
    basketRate: rate(p.addedToBasket, p.viewers),
    viewerBuyers: p.viewerBuyers,
    notBought: Math.max(0, p.viewers - p.viewerBuyers),
    buyRate: rate(p.viewerBuyers, p.viewers),
    readMostRate: rate(p.readMost, p.viewers),
    averageSeconds: p.views ? Math.round(p.engagedSeconds / p.views) : null,
    orders: p.orders,
    units: p.units,
  };
}

/** Who a visitor row is, as the console shows it (D-114). */
function visitorRow(v: VisitorRow) {
  return {
    personId: v.personId,
    who: v.userId
      ? {
          kind: 'customer' as const,
          customerId: v.userId,
          name: v.fullName,
          phone: v.phone,
          email: realEmail(v.email),
        }
      : v.orderId
        ? {
            kind: 'guest' as const,
            name: v.guestName,
            phone: v.guestPhone,
            email: null,
          }
        : null,
    level: v.level,
    returning: v.returning,
    browsers: v.browsers,
    sessions: v.sessions,
    pageViews: v.pageViews,
    productsViewed: v.productsViewed,
    wishlistAdds: v.wishlistAdds,
    basketAdds: v.basketAdds,
    checkouts: v.checkouts,
    orders: v.orders,
    engagedSeconds: v.engagedSeconds,
    firstSeenAt: v.firstSeenAt,
    lastSeenAt: v.lastSeenAt,
    source: v.source,
  };
}

@Injectable()
export class ReportService {
  constructor(private readonly repo: ReportRepository) {}

  private range(q: ReportQueryDto): ReportRange {
    const r = reportRange(q, new Date());
    if ('problem' in r) throw new BadRequestException(r.problem);
    return r;
  }

  private filter(q: ReportQueryDto): ReportFilter {
    return { source: q.source, campaign: q.campaign };
  }

  /** One row per Dhaka day, every day present (zeros, not gaps). */
  private async series(r: ReportRange, f: ReportFilter) {
    const [placed, paid, refunds, delivered] = await Promise.all([
      this.repo.placedByDay(r.start, r.end, f),
      this.repo.paidByDay(r.start, r.end, f),
      this.repo.refundsByDay(r.start, r.end, f),
      this.repo.deliveredByDay(r.start, r.end, f),
    ]);
    const by = <T extends { day: string }>(rows: T[]) =>
      new Map(rows.map((x) => [x.day, x]));
    const P = by(placed);
    const Q = by(paid);
    const R = by(refunds);
    const D = by(delivered);
    return r.days.map((d) => {
      const received = m(Q.get(d)?.amount);
      const refunded = m(R.get(d)?.amount);
      return {
        day: d,
        ordersPlaced: n(P.get(d)?.orders),
        ordersCancelled: n(P.get(d)?.cancelled),
        orderValue: m(P.get(d)?.value),
        paymentsReceived: received,
        refunds: refunded,
        moneyReceived: subtract(received, refunded),
        paidOrders: n(Q.get(d)?.orders),
        delivered: n(D.get(d)?.orders),
      };
    });
  }

  /**
   * Today in Dhaka by the same definitions as the report (the console home,
   * D-109): orders placed, and money received net of refunds.
   */
  async today(now = new Date()) {
    const day = dhakaDate(now);
    const r = reportRange({ from: day, to: day }, now);
    if ('problem' in r) throw new BadRequestException(r.problem);
    const [d] = await this.series(r, {});
    return {
      day,
      ordersPlaced: d.ordersPlaced,
      moneyReceived: fixed(d.moneyReceived),
    };
  }

  async overview(q: ReportQueryDto) {
    const r = this.range(q);
    const f = this.filter(q);
    const filtered = !!(f.source || f.campaign);
    const keptFrom = rawKeptFrom(new Date());
    const partial = r.from < keptFrom;
    const [days, visitors, orders, products, sources, choices, customers] =
      await Promise.all([
        this.series(r, f),
        // Never before the raw window, whether or not the sweep has folded
        // those days yet: the figures must match the note.
        this.repo.funnelVisitors(
          partial ? dhakaDayStart(keptFrom) : r.start,
          r.end,
          f,
        ),
        this.repo.funnelOrders(r.start, r.end, f),
        this.repo.topProducts(r.start, r.end, f, TOP),
        this.repo.bySource(r.start, r.end, f),
        this.repo.choices(r.start, r.end),
        filtered
          ? Promise.resolve(null)
          : this.repo.newCustomers(r.start, r.end),
      ]);

    const total = <
      K extends 'ordersPlaced' | 'ordersCancelled' | 'paidOrders' | 'delivered',
    >(
      k: K,
    ) => days.reduce((a, d) => a + d[k], 0);
    const money$ = (
      k: 'orderValue' | 'paymentsReceived' | 'refunds' | 'moneyReceived',
    ) => sum(days.map((d) => d[k]));
    const placed = total('ordersPlaced');
    const cancelled = total('ordersCancelled');
    const value = money$('orderValue');
    const kept = placed - cancelled;

    const steps = [
      { key: 'visitors', count: n(visitors?.visitors), unit: 'visitors' },
      { key: 'productViews', count: n(visitors?.viewed), unit: 'visitors' },
      { key: 'addToCart', count: n(visitors?.carted), unit: 'visitors' },
      {
        key: 'checkoutStarted',
        count: n(visitors?.checkout),
        unit: 'visitors',
      },
      { key: 'orderPlaced', count: n(orders?.placed), unit: 'orders' },
      { key: 'paymentCompleted', count: n(orders?.paid), unit: 'orders' },
      { key: 'orderDelivered', count: n(orders?.delivered), unit: 'orders' },
    ];

    return {
      range: { from: r.from, to: r.to },
      filter: { source: f.source ?? null, campaign: f.campaign ?? null },
      totals: {
        ordersPlaced: placed,
        ordersCancelled: cancelled,
        orderValue: fixed(value),
        averageOrderValue: kept > 0 ? fixed(value.dividedBy(kept)) : null,
        moneyReceived: fixed(money$('moneyReceived')),
        paymentsReceived: fixed(money$('paymentsReceived')),
        refunds: fixed(money$('refunds')),
        paidOrders: total('paidOrders'),
        delivered: total('delivered'),
        newCustomers: customers,
      },
      series: days.map((d) => ({
        ...d,
        orderValue: fixed(d.orderValue),
        paymentsReceived: fixed(d.paymentsReceived),
        refunds: fixed(d.refunds),
        moneyReceived: fixed(d.moneyReceived),
      })),
      funnel: steps.map((s, i) => ({
        ...s,
        // Step rates compare like with like: visitors with visitors, orders with orders.
        ofPrevious:
          i > 0 && steps[i - 1].unit === s.unit
            ? rate(s.count, steps[i - 1].count)
            : null,
      })),
      // Raw events older than 13 months are folded into daily totals, which
      // cannot give distinct visitors over a range: the visitor steps then
      // cover only the days from `visitorsCountedFrom` (null when the range is
      // all raw), and a conversion rate over the whole range would be wrong.
      conversionRate: partial
        ? null
        : rate(n(orders?.placed), n(visitors?.visitors)),
      visitorsCountedFrom: partial ? keptFrom : null,
      topProducts: products.map((p) => ({
        productId: p.productId,
        name: p.name,
        units: n(p.units),
        orders: n(p.orders),
        value: fixed(m(p.value)),
      })),
      sources: sources.map((s) => ({
        source: s.source ?? UNKNOWN,
        medium: s.medium,
        orders: n(s.orders),
        orderValue: fixed(m(s.value)),
        moneyReceived: fixed(m(s.received)),
      })),
      choices,
      definitions: DEFINITIONS,
    };
  }

  /**
   * Visit data older than 13 months is folded into daily totals, which know
   * no people or products: a range reaching past that counts from there.
   */
  private rawRange(r: ReportRange) {
    const keptFrom = rawKeptFrom(new Date());
    const partial = r.from < keptFrom;
    return {
      start: partial ? dhakaDayStart(keptFrom) : r.start,
      countedFrom: partial ? keptFrom : null,
    };
  }

  /** Per product: looked, basket, bought, attention (D-114). */
  async productInterest(q: InterestQueryDto) {
    const r = this.range(q);
    const f = this.filter(q);
    const sort: InterestSort = q.sort ?? 'viewers';
    const { start, countedFrom } = this.rawRange(r);
    const rows = await this.repo.productInterest(
      start,
      r.end,
      f,
      sort,
      INTEREST_ROWS,
    );
    return {
      range: { from: r.from, to: r.to },
      filter: { source: f.source ?? null, campaign: f.campaign ?? null },
      sort,
      countedFrom,
      rows: rows.map(interestRow),
      definitions: INTEREST_DEFINITIONS,
    };
  }

  /** The people behind the visits, most interested first (D-114). */
  async visitors(q: VisitorsQueryDto) {
    const r = this.range(q);
    const { start, countedFrom } = this.rawRange(r);
    const page = q.page ?? 1;
    const [rows, summary] = await Promise.all([
      this.repo.visitors(
        start,
        r.end,
        {
          level: q.level,
          identified: q.identified === 'yes',
          productId: q.productId,
          q: q.q,
        },
        (page - 1) * VISITOR_PAGE,
        VISITOR_PAGE,
      ),
      this.repo.visitorSummary(start, r.end),
    ]);
    const total = n(rows[0]?.total);
    return {
      range: { from: r.from, to: r.to },
      countedFrom,
      summary,
      rows: rows.map(visitorRow),
      meta: {
        pageNumber: page,
        pageSize: VISITOR_PAGE,
        totalPages: Math.max(1, Math.ceil(total / VISITOR_PAGE)),
        totalCount: total,
      },
      definitions: INTEREST_DEFINITIONS,
    };
  }

  /** One person: their figures for the period and what they did, newest first. */
  async visitor(personId: string, q: VisitorRangeDto) {
    const person: Person | null = parsePerson(personId);
    if (!person) throw new NotFoundException('Unknown visitor');
    const r = this.range(q);
    const { start, countedFrom } = this.rawRange(r);
    const [rows, keys] = await Promise.all([
      this.repo.visitors(start, r.end, { person }, 0, 1),
      this.repo.visitorKeysOf(person),
    ]);
    const timeline = await this.repo.visitorTimeline(
      keys,
      start,
      r.end,
      TIMELINE_ROWS,
    );
    return {
      range: { from: r.from, to: r.to },
      countedFrom,
      visitor: rows[0] ? visitorRow(rows[0]) : null,
      timeline: timeline.map((e) => ({
        name: e.name,
        at: e.occurredAt,
        path: e.path,
        product: e.productId ? { id: e.productId, name: e.productName } : null,
        quantity: e.quantity,
        searchTerm: e.searchTerm,
        listName: e.listName,
        scrollPercent: e.scrollPercent,
        engagedSeconds: e.engagedSeconds,
        orderNumber: e.orderNumber,
        value: e.value ? fixed(m(e.value)) : null,
        source: e.source,
        medium: e.medium,
        campaign: e.campaign,
        // Which visit it belongs to; an opaque label, not the stored key.
        visit: e.sessionKey ? e.sessionKey.slice(0, 8) : null,
      })),
      truncated: timeline.length === TIMELINE_ROWS,
      definitions: INTEREST_DEFINITIONS,
    };
  }

  /** A report as CSV (formula-safe, UTF-8 with BOM for Excel). */
  async csv(type: ReportType, q: ReportQueryDto) {
    const r = this.range(q);
    const f = this.filter(q);
    if (type === 'sales') {
      const days = await this.series(r, f);
      return toCsv(
        [
          'day',
          'orders_placed',
          'orders_cancelled',
          'order_value_bdt',
          'payments_received_bdt',
          'refunds_bdt',
          'money_received_bdt',
          'paid_orders',
          'delivered',
        ],
        days.map((d) => [
          d.day,
          d.ordersPlaced,
          d.ordersCancelled,
          fixed(d.orderValue),
          fixed(d.paymentsReceived),
          fixed(d.refunds),
          fixed(d.moneyReceived),
          d.paidOrders,
          d.delivered,
        ]),
      );
    }
    if (type === 'interest') {
      const { start } = this.rawRange(r);
      const rows = await this.repo.productInterest(
        start,
        r.end,
        f,
        'viewers',
        EXPORT_ROWS,
      );
      return toCsv(
        [
          'product',
          'views',
          'viewers',
          'wishlisted',
          'added_to_basket',
          'viewers_who_ordered',
          'viewers_not_ordered',
          'read_most_pct',
          'average_seconds',
          'orders',
          'units',
        ],
        rows
          .map(interestRow)
          .map((p) => [
            p.name,
            p.views,
            p.viewers,
            p.wishlisted,
            p.addedToBasket,
            p.viewerBuyers,
            p.notBought,
            p.readMostRate ?? '',
            p.averageSeconds ?? '',
            p.orders,
            p.units,
          ]),
      );
    }
    if (type === 'products') {
      const rows = await this.repo.topProducts(r.start, r.end, f, EXPORT_ROWS);
      return toCsv(
        ['product', 'units', 'orders', 'order_value_bdt'],
        rows.map((p) => [p.name, n(p.units), n(p.orders), fixed(m(p.value))]),
      );
    }
    const rows = await this.repo.bySource(r.start, r.end, f);
    return toCsv(
      [
        'source',
        'medium',
        'orders_placed',
        'order_value_bdt',
        'money_received_bdt',
      ],
      rows.map((s) => [
        s.source ?? UNKNOWN,
        s.medium,
        n(s.orders),
        fixed(m(s.value)),
        fixed(m(s.received)),
      ]),
    );
  }

  /** Delivery outcomes of the orders that left in the period (M-62, D-95). */
  /** Coco's greetings (D-117): said, used, hushed, per kind. Counts only. */
  async coco(q: ReportQueryDto) {
    const r = this.range(q);
    return {
      from: r.from,
      to: r.to,
      definitions: COCO_DEFINITIONS,
      ...rollUpCoco(await this.repo.cocoEvents(r.start, r.end)),
    };
  }

  async delivery(q: ReportQueryDto) {
    const r = this.range(q);
    const rows = await this.repo.deliveryOutcomes(
      r.start,
      r.end,
      this.filter(q),
    );
    return {
      from: r.from,
      to: r.to,
      definitions: DELIVERY_DEFINITIONS,
      ...rollUp(rows.map((x) => ({ ...x, orders: Number(x.orders) }))),
    };
  }

  /** Real-visitor page speed (D-86), whole shop and per kind of page. */
  async webVitals(q: WebVitalsQueryDto, now = new Date()) {
    const days = q.days ?? 28;
    const since = new Date(now.getTime() - days * 86_400_000);
    const [overall, routes] = await Promise.all([
      this.repo.webVitals(since, q.device, false),
      this.repo.webVitals(since, q.device, true),
    ]);
    const shape = (r: VitalRow) => ({
      samples: r.samples,
      p75:
        r.metric === 'CLS'
          ? Math.round(r.p75 * 1000) / 1000
          : Math.round(r.p75),
      rating: rateVital(r.metric as WebVitalMetric, r.p75),
      good: Math.round(r.good * 1000) / 1000,
      poor: Math.round(r.poor * 1000) / 1000,
    });
    const byRoute = new Map<string, Record<string, ReturnType<typeof shape>>>();
    for (const r of routes)
      byRoute.set(r.route, {
        ...(byRoute.get(r.route) ?? {}),
        [r.metric]: shape(r),
      });
    return {
      days,
      device: q.device ?? null,
      minSamples: VITALS_MIN_SAMPLES,
      thresholds: THRESHOLDS,
      overall: Object.fromEntries(overall.map((r) => [r.metric, shape(r)])),
      routes: [...byRoute.entries()]
        .map(([route, metrics]) => ({
          route,
          samples: Math.max(...Object.values(metrics).map((m) => m.samples)),
          metrics,
        }))
        .sort((a, b) => b.samples - a.samples),
    };
  }
}
