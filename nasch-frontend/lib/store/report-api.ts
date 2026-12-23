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

export const reportApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    reportOverview: b.query<Overview, ReportFilter>({
      query: (f) => ({
        url: "/admin/reports/overview",
        params: reportParams(f),
      }),
      transformResponse: unwrap as (r: unknown) => Overview,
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

export const { useReportOverviewQuery, useReportCsvMutation } = reportApi;
