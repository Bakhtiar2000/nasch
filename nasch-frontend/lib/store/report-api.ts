import { reportParams, type ReportFilter } from "@/lib/admin/reports";
import { baseApi, unwrap } from "./base-api";

export interface DayRow {
  day: string;
  ordersPlaced: number;
  ordersCancelled: number;
  orderValue: string;
  paymentsReceived: string;
  refunds: string;
  moneyReceived: string;
  paidOrders: number;
  delivered: number;
}

export interface FunnelStep {
  key:
    | "visitors"
    | "productViews"
    | "addToCart"
    | "checkoutStarted"
    | "orderPlaced"
    | "paymentCompleted"
    | "orderDelivered";
  count: number;
  unit: "visitors" | "orders";
  ofPrevious: number | null;
}

export interface Overview {
  range: { from: string; to: string };
  filter: { source: string | null; campaign: string | null };
  totals: {
    ordersPlaced: number;
    ordersCancelled: number;
    orderValue: string;
    averageOrderValue: string | null;
    moneyReceived: string;
    paymentsReceived: string;
    refunds: string;
    paidOrders: number;
    delivered: number;
    newCustomers: number | null;
  };
  series: DayRow[];
  funnel: FunnelStep[];
  conversionRate: number | null;
  /** Set when the range reaches past the 13 months of raw visit data. */
  visitorsCountedFrom: string | null;
  topProducts: {
    productId: string;
    name: string;
    units: number;
    orders: number;
    value: string;
  }[];
  sources: {
    source: string;
    medium: string | null;
    orders: number;
    orderValue: string;
    moneyReceived: string;
  }[];
  choices: { sources: string[]; campaigns: string[] };
  definitions: Record<string, string>;
}

/** One measure's figures (D-86): 75th percentile and the share good / poor. */
export interface VitalFigure {
  samples: number;
  p75: number;
  rating: "GOOD" | "NEEDS_IMPROVEMENT" | "POOR";
  good: number;
  poor: number;
}
export type VitalName = "LCP" | "INP" | "CLS" | "FCP" | "TTFB";
export interface WebVitalsReport {
  days: 7 | 28 | 90;
  device: "MOBILE" | "DESKTOP" | null;
  minSamples: number;
  thresholds: Record<VitalName, [number, number]>;
  overall: Partial<Record<VitalName, VitalFigure>>;
  routes: {
    route: string;
    samples: number;
    metrics: Partial<Record<VitalName, VitalFigure>>;
  }[];
}

/** Coco's greetings (D-117): said, button used, hushed, per kind. */
export interface CocoLineFigures {
  stage: string;
  shown: number;
  clicked: number;
  hushed: number;
  clickRate: number | null;
  hushRate: number | null;
}
export interface CocoReport {
  from: string;
  to: string;
  definitions: { shown: string; clicked: string; hushed: string };
  total: CocoLineFigures;
  stages: CocoLineFigures[];
}

/** Delivery outcomes (M-62, D-95): what left in the period and how it ended. */
export interface OutcomeFigures {
  dispatched: number;
  delivered: number;
  failed: number;
  open: number;
  failureRate: number | null;
  failedValue: string;
}
export interface OutcomeGroup extends OutcomeFigures {
  key: string;
  label: string;
}
export interface DeliveryReport {
  from: string;
  to: string;
  definitions: Record<string, string>;
  totals: OutcomeFigures;
  byDistrict: OutcomeGroup[];
  byRisk: OutcomeGroup[];
  byCustomer: OutcomeGroup[];
  byPayment: OutcomeGroup[];
}

/** Interest per product (D-114): browsers that looked, basketed, bought. */
export interface InterestRow {
  productId: string;
  name: string;
  slug: string;
  views: number;
  viewers: number;
  wishlisted: number;
  addedToBasket: number;
  basketRate: number | null;
  viewerBuyers: number;
  notBought: number;
  buyRate: number | null;
  readMostRate: number | null;
  averageSeconds: number | null;
  orders: number;
  units: number;
}
export type InterestSort = "viewers" | "notBought" | "basket";
export interface InterestReport {
  range: { from: string; to: string };
  sort: InterestSort;
  countedFrom: string | null;
  rows: InterestRow[];
  definitions: Record<string, string>;
}

export type InterestLevel = "HOT" | "WARM" | "ORDERED" | "BROWSING";
export interface VisitorRow {
  personId: string;
  who: {
    kind: "customer" | "guest";
    customerId?: string;
    name: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  level: InterestLevel;
  returning: boolean;
  browsers: number;
  sessions: number;
  pageViews: number;
  productsViewed: number;
  wishlistAdds: number;
  basketAdds: number;
  checkouts: number;
  orders: number;
  engagedSeconds: number;
  firstSeenAt: string;
  lastSeenAt: string;
  source: string | null;
}
export interface VisitorsReport {
  range: { from: string; to: string };
  countedFrom: string | null;
  summary: {
    visitors: number;
    identified: number;
    returning: number;
    hot: number;
    warm: number;
    ordered: number;
    browsing: number;
  };
  rows: VisitorRow[];
  meta: {
    pageNumber: number;
    pageSize: number;
    totalPages: number;
    totalCount: number;
  };
  definitions: Record<string, string>;
}
export interface VisitorsFilter {
  from: string;
  to: string;
  level: "" | InterestLevel;
  identified: boolean;
  productId: string;
  q: string;
  page: number;
}
export interface TimelineEvent {
  name: string;
  at: string;
  path: string | null;
  product: { id: string; name: string | null } | null;
  quantity: number | null;
  searchTerm: string | null;
  listName: string | null;
  scrollPercent: number | null;
  engagedSeconds: number | null;
  orderNumber: string | null;
  value: string | null;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  visit: string | null;
}
export interface VisitorDetail {
  visitor: VisitorRow | null;
  timeline: TimelineEvent[];
  truncated: boolean;
}

export const reportApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    reportOverview: b.query<Overview, ReportFilter>({
      query: (f) => ({
        url: "/admin/reports/overview",
        params: reportParams(f),
      }),
      transformResponse: unwrap as (r: unknown) => Overview,
    }),
    webVitals: b.query<
      WebVitalsReport,
      { days: 7 | 28 | 90; device: "" | "MOBILE" | "DESKTOP" }
    >({
      query: ({ days, device }) => ({
        url: "/admin/reports/web-vitals",
        params: { days, ...(device ? { device } : {}) },
      }),
      transformResponse: unwrap as (r: unknown) => WebVitalsReport,
    }),
    cocoReport: b.query<CocoReport, { from: string; to: string }>({
      query: (params) => ({ url: "/admin/reports/coco", params }),
      transformResponse: unwrap as (r: unknown) => CocoReport,
    }),
    deliveryReport: b.query<DeliveryReport, { from: string; to: string }>({
      query: (params) => ({ url: "/admin/reports/delivery", params }),
      transformResponse: unwrap as (r: unknown) => DeliveryReport,
    }),
    productInterest: b.query<
      InterestReport,
      ReportFilter & { sort: InterestSort }
    >({
      query: ({ sort, ...f }) => ({
        url: "/admin/reports/interest",
        params: { ...reportParams(f), sort },
      }),
      transformResponse: unwrap as (r: unknown) => InterestReport,
    }),
    visitors: b.query<VisitorsReport, VisitorsFilter>({
      query: (f) => ({
        url: "/admin/reports/visitors",
        params: {
          from: f.from,
          to: f.to,
          page: f.page,
          ...(f.level ? { level: f.level } : {}),
          ...(f.identified ? { identified: "yes" } : {}),
          ...(f.productId ? { productId: f.productId } : {}),
          ...(f.q.trim().length >= 2 ? { q: f.q.trim() } : {}),
        },
      }),
      transformResponse: unwrap as (r: unknown) => VisitorsReport,
    }),
    visitor: b.query<
      VisitorDetail,
      { personId: string; from: string; to: string }
    >({
      query: ({ personId, from, to }) => ({
        url: `/admin/reports/visitors/${encodeURIComponent(personId)}`,
        params: { from, to },
      }),
      transformResponse: unwrap as (r: unknown) => VisitorDetail,
    }),
    reportCsv: b.mutation<
      string,
      ReportFilter & { type: "sales" | "products" | "sources" | "interest" }
    >({
      query: ({ type, ...f }) => ({
        url: `/admin/reports/${type}.csv`,
        method: "GET",
        params: reportParams(f),
        responseHandler: "text",
      }),
    }),
  }),
});

export const {
  useProductInterestQuery,
  useVisitorsQuery,
  useVisitorQuery,
  useReportOverviewQuery,
  useReportCsvMutation,
  useWebVitalsQuery,
  useDeliveryReportQuery,
  useCocoReportQuery,
} = reportApi;
