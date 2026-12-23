import { baseApi, unwrap } from "./base-api";
import type { ProductCard } from "../catalogue/types";

const cast = <T>() => unwrap as (r: unknown) => T;

export interface MarketingPrefs {
  email: { address: string; verified: boolean; granted: boolean } | null;
  sms: { phone: string; verified: boolean; granted: boolean } | null;
}

export const engagementApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    wishlist: b.query<ProductCard[], string>({
      query: (lang) => ({ url: "/wishlist", params: { lang } }),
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
      Record<string, unknown>
    >({
      query: (body) => ({ url: "/inquiries", method: "POST", body }),
      transformResponse: cast<{ received: boolean; reference?: string }>(),
    }),
    subscribe: b.mutation<unknown, { email: string; website?: string }>({
      query: (body) => ({ url: "/newsletter/subscribe", method: "POST", body }),
    }),
    confirmSubscription: b.mutation<unknown, string>({
      query: (token) => ({
        url: "/newsletter/confirm",
        method: "POST",
        body: { token },
      }),
    }),
    unsubscribe: b.mutation<unknown, { email: string; token: string }>({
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
    recentProducts: b.query<ProductCard[], { slugs: string[]; lang: string }>({
      query: ({ slugs, lang }) => ({
        url: "/products/recent",
        params: { slugs: slugs.join(","), lang },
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
