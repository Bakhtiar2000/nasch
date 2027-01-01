import { baseApi, unwrap } from "./base-api";
import { withoutBotCheck, type WithBotCheck } from "../bot-check";
import type { ProductCard } from "../catalogue/types";

const cast = <T>() => unwrap as (r: unknown) => T;

export interface MarketingPrefs {
  email: { address: string; verified: boolean; granted: boolean } | null;
  sms: { phone: string; verified: boolean; granted: boolean } | null;
}

export const engagementApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    wishlist: b.query<ProductCard[], void>({
      query: () => "/wishlist",
      transformResponse: cast<ProductCard[]>(),
      providesTags: ["Wishlist"],
    }),
    wishlistIds: b.query<string[], void>({
      query: () => "/wishlist/ids",
      transformResponse: cast<string[]>(),
      providesTags: ["Wishlist"],
    }),
    setSaved: b.mutation<string[], { productId: string; saved: boolean }>({
      query: ({ productId, saved }) => ({
        url: `/wishlist/${productId}`,
        method: saved ? "PUT" : "DELETE",
      }),
      transformResponse: cast<string[]>(),
      invalidatesTags: ["Wishlist"],
    }),
    stockAlerts: b.query<string[], void>({
      query: () => "/stock-alerts",
      transformResponse: cast<string[]>(),
      providesTags: ["StockAlerts"],
    }),
    setStockAlert: b.mutation<string[], { variantId: string; on: boolean }>({
      query: ({ variantId, on }) => ({
        url: `/stock-alerts/${variantId}`,
        method: on ? "PUT" : "DELETE",
      }),
      transformResponse: cast<string[]>(),
      invalidatesTags: ["StockAlerts"],
    }),
    sendInquiry: b.mutation<
      { received: boolean; reference?: string },
      WithBotCheck<Record<string, unknown>>
    >({
      query: (arg) => ({
        url: "/inquiries",
        method: "POST",
        ...withoutBotCheck(arg),
      }),
      transformResponse: cast<{ received: boolean; reference?: string }>(),
    }),
    subscribe: b.mutation<
      unknown,
      WithBotCheck<{ email: string; website?: string }>
    >({
      query: (arg) => ({
        url: "/newsletter/subscribe",
        method: "POST",
        ...withoutBotCheck(arg),
      }),
    }),
    confirmSubscription: b.mutation<unknown, string>({
      // Notices (D-110): The page itself is the answer.
      extraOptions: { notify: "none" },
      query: (token) => ({
        url: "/newsletter/confirm",
        method: "POST",
        body: { token },
      }),
    }),
    unsubscribe: b.mutation<unknown, { email: string; token: string }>({
      // Notices (D-110): The page itself is the answer.
      extraOptions: { notify: "none" },
      query: (body) => ({
        url: "/newsletter/unsubscribe",
        method: "POST",
        body,
      }),
    }),
    marketingPrefs: b.query<MarketingPrefs, void>({
      query: () => "/users/me/marketing",
      transformResponse: cast<MarketingPrefs>(),
      providesTags: ["Me"],
    }),
    setMarketingPrefs: b.mutation<
      MarketingPrefs,
      { email?: boolean; sms?: boolean }
    >({
      query: (body) => ({ url: "/users/me/marketing", method: "PUT", body }),
      transformResponse: cast<MarketingPrefs>(),
      invalidatesTags: ["Me"],
    }),
    /** Cards for remembered slugs; prices are always current. */
    recentProducts: b.query<ProductCard[], { slugs: string[] }>({
      query: ({ slugs }) => ({
        url: "/products/recent",
        params: { slugs: slugs.join(",") },
      }),
      transformResponse: cast<ProductCard[]>(),
    }),
  }),
});

export const {
  useWishlistQuery,
  useWishlistIdsQuery,
  useSetSavedMutation,
  useStockAlertsQuery,
  useSetStockAlertMutation,
  useRecentProductsQuery,
  useSendInquiryMutation,
  useSubscribeMutation,
  useConfirmSubscriptionMutation,
  useUnsubscribeMutation,
  useMarketingPrefsQuery,
  useSetMarketingPrefsMutation,
} = engagementApi;
