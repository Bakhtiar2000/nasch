import type { QuoteView } from "@/lib/admin/quotes";
import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

/** Quotes for corporate and bulk leads (M-71, D-103). */
export const quoteApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    leadQuotes: b.query<QuoteView[], string>({
      query: (leadId) => `/admin/leads/${encodeURIComponent(leadId)}/quotes`,
      transformResponse: cast<QuoteView[]>(),
      providesTags: ["Quotes"],
    }),
    salesQuote: b.query<QuoteView, string>({
      query: (id) => `/admin/quotes/${encodeURIComponent(id)}`,
      transformResponse: cast<QuoteView>(),
      providesTags: ["Quotes"],
    }),
    createQuote: b.mutation<
      QuoteView,
      { leadId: string; body: Record<string, unknown> }
    >({
      query: ({ leadId, body }) => ({
        url: `/admin/leads/${encodeURIComponent(leadId)}/quotes`,
        method: "POST",
        body,
      }),
      transformResponse: cast<QuoteView>(),
      invalidatesTags: ["Quotes", "Leads"],
    }),
    withdrawQuote: b.mutation<QuoteView, string>({
      query: (id) => ({
        url: `/admin/quotes/${encodeURIComponent(id)}/withdraw`,
        method: "POST",
      }),
      transformResponse: cast<QuoteView>(),
      invalidatesTags: ["Quotes"],
    }),
    orderQuote: b.mutation<
      { id: string; orderNumber: string },
      { id: string; body: Record<string, unknown>; key: string }
    >({
      query: ({ id, body, key }) => ({
        url: `/admin/quotes/${encodeURIComponent(id)}/order`,
        method: "POST",
        headers: { "idempotency-key": key },
        body,
      }),
      transformResponse: cast<{ id: string; orderNumber: string }>(),
      invalidatesTags: ["Quotes", "Leads", "Orders"],
    }),
  }),
});

export const {
  useLeadQuotesQuery,
  useSalesQuoteQuery,
  useCreateQuoteMutation,
  useWithdrawQuoteMutation,
  useOrderQuoteMutation,
} = quoteApi;
