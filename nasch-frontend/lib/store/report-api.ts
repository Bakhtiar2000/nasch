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
    deliveryReport: b.query<DeliveryReport, { from: string; to: string }>({
      query: (params) => ({ url: "/admin/reports/delivery", params }),
      transformResponse: unwrap as (r: unknown) => DeliveryReport,
    }),
    reportCsv: b.mutation<
      string,
      ReportFilter & { type: "sales" | "products" | "sources" }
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
  useReportOverviewQuery,
  useReportCsvMutation,
  useWebVitalsQuery,
  useDeliveryReportQuery,
} = reportApi;
