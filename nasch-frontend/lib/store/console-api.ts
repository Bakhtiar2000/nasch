import { baseApi, unwrap } from "./base-api";

/** `GET /admin/console/summary` (D-109): only the parts this account may see. */
export interface ConsoleSummary {
  orders?: { toConfirm: number; held: number; cashToCollect: number };
  returns?: { requested: number };
  stock?: { low: number; expiringLots: number; expiryWindowDays: number };
  moderation?: { reviews: number; questions: number };
  leads?: { new: number };
  today?: { day: string; ordersPlaced: number; moneyReceived: string };
}

/** How often the menu badges refresh while the console is open. */
export const SUMMARY_POLL_MS = 60_000;

export const consoleApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    consoleSummary: b.query<ConsoleSummary, void>({
      query: () => "/admin/console/summary",
      transformResponse: unwrap as (r: unknown) => ConsoleSummary,
      // Any change to what it counts refetches it: confirming an order,
      // approving a review, answering a lead, writing off a lot.
      providesTags: [
        "ConsoleSummary",
        "Orders",
        "Returns",
        "Reviews",
        "Leads",
        "Lots",
        "Inventory",
      ],
    }),
  }),
});

export const { useConsoleSummaryQuery } = consoleApi;
