import { attributionForOrder, track } from "../analytics/client";
import { baseApi, unwrap } from "./base-api";
import { clearCartToken, ensureCartToken, getCartToken } from "../cart/token";
import type { Cart, OrderView, Place, Quote, ReturnView } from "../cart/types";

const cast = <T>() => unwrap as (r: unknown) => T;

/** Keep the browser's token in step with what the server says about the basket. */
const sync = (cart: Cart): Cart => {
  if (cart.guestTokenRetired) clearCartToken();
  return cart;
};

export const shopApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    // `who` only keys the cache so the basket reloads when someone signs in/out.
    cart: b.query<Cart, { who: string; lang: string }>({
      query: ({ lang }) => `/cart?lang=${lang}`,
      transformResponse: (r: unknown) => sync(cast<Cart>()(r)),
      providesTags: ["Cart"],
    }),
    addToCart: b.mutation<
      Cart,
      { variantId: string; quantity: number; lang: string }
    >({
      query: ({ lang, ...body }) => {
        ensureCartToken();
        return { url: `/cart/items?lang=${lang}`, method: "POST", body };
      },
      transformResponse: (r: unknown) => sync(cast<Cart>()(r)),
      invalidatesTags: ["Cart"],
      async onQueryStarted({ variantId, quantity, lang }, { queryFulfilled }) {
        const { data } = await queryFulfilled.catch(() => ({ data: null }));
        const line = data?.lines.find((l) => l.variantId === variantId);
        if (line)
          track("add_to_cart", {
            productId: line.productId,
            quantity,
            locale: lang === "en" ? "en" : "bn",
          });
      },
    }),
    setQuantity: b.mutation<
      Cart,
      { variantId: string; quantity: number; lang: string }
    >({
      query: ({ variantId, quantity, lang }) => ({
        url: `/cart/items/${variantId}?lang=${lang}`,
        method: "PATCH",
        body: { quantity },
      }),
      transformResponse: cast<Cart>(),
      invalidatesTags: ["Cart"],
    }),
    removeFromCart: b.mutation<
      Cart,
      { variantId: string; lang: string; productId?: string }
    >({
      query: ({ variantId, lang }) => ({
        url: `/cart/items/${variantId}?lang=${lang}`,
        method: "DELETE",
      }),
      transformResponse: cast<Cart>(),
      invalidatesTags: ["Cart"],
      async onQueryStarted({ productId, lang }, { queryFulfilled }) {
        if (await queryFulfilled.then(() => true).catch(() => false))
          track("remove_from_cart", {
            productId,
            locale: lang === "en" ? "en" : "bn",
          });
      },
    }),
    quote: b.mutation<
      Quote,
      { thanaId: string; couponCode?: string; lang: string }
    >({
      query: ({ lang, ...body }) => ({
        url: `/checkout/quote?lang=${lang}`,
        method: "POST",
        body,
      }),
      transformResponse: cast<Quote>(),
    }),
    placeOrder: b.mutation<
      OrderView,
      { body: Record<string, unknown>; key: string; lang: string }
    >({
      // Where the customer came from goes with the order (M-42, D-23).
      query: ({ body, key, lang }) => ({
        url: `/orders?lang=${lang}`,
        method: "POST",
        headers: { "idempotency-key": key },
        body: { ...body, attribution: attributionForOrder() },
      }),
      transformResponse: cast<OrderView>(),
      invalidatesTags: ["Cart", "Orders"],
    }),
    /** By number + phone, or number + the token from the signed SMS link. */
    trackOrder: b.query<
      OrderView,
      { number: string; phone?: string; t?: string }
    >({
      query: ({ number, phone, t }) => ({
        url: "/orders/track",
        params: { number, ...(t ? { t } : { phone }) },
      }),
      transformResponse: cast<OrderView>(),
    }),
    myOrder: b.query<OrderView, string>({
      query: (number) => `/orders/${encodeURIComponent(number)}`,
      transformResponse: cast<OrderView>(),
      providesTags: ["Orders"],
    }),
    cancelMyOrder: b.mutation<OrderView, string>({
      query: (number) => ({
        url: `/orders/${encodeURIComponent(number)}/cancel`,
        method: "POST",
        body: {},
      }),
      transformResponse: cast<OrderView>(),
      invalidatesTags: ["Orders"],
    }),
    /** Settings any visitor may read (store name, support contacts, …). */
    publicSettings: b.query<Record<string, unknown>, void>({
      query: () => "/settings/public",
      transformResponse: cast<Record<string, unknown>>(),
    }),
    myReturns: b.query<ReturnView[], string>({
      query: (number) => `/orders/${encodeURIComponent(number)}/returns`,
      transformResponse: cast<ReturnView[]>(),
      providesTags: ["Returns"],
    }),
    requestReturn: b.mutation<
      ReturnView,
      {
        number: string;
        body: {
          reason: string;
          note?: string;
          items: { orderItemId: string; quantity: number }[];
        };
      }
    >({
      query: ({ number, body }) => ({
        url: `/orders/${encodeURIComponent(number)}/returns`,
        method: "POST",
        body,
      }),
      transformResponse: cast<ReturnView>(),
      invalidatesTags: ["Returns", "Orders"],
    }),
    myOrders: b.query<OrderView[], void>({
      query: () => "/orders",
      transformResponse: cast<OrderView[]>(),
      providesTags: ["Orders"],
    }),
    divisions: b.query<Place[], void>({
      query: () => "/locations/divisions",
      transformResponse: cast<Place[]>(),
    }),
    districts: b.query<Place[], string>({
      query: (parentId) => `/locations/districts?parentId=${parentId}`,
      transformResponse: cast<Place[]>(),
    }),
    thanas: b.query<Place[], string>({
      query: (parentId) => `/locations/thanas?parentId=${parentId}`,
      transformResponse: cast<Place[]>(),
    }),
  }),
});

export const {
  useCartQuery,
  useAddToCartMutation,
  useSetQuantityMutation,
  useRemoveFromCartMutation,
  useQuoteMutation,
  usePlaceOrderMutation,
  useTrackOrderQuery,
  useMyOrdersQuery,
  useMyOrderQuery,
  useCancelMyOrderMutation,
  useMyReturnsQuery,
  usePublicSettingsQuery,
  useRequestReturnMutation,
  useDivisionsQuery,
  useDistrictsQuery,
  useThanasQuery,
} = shopApi;

export { getCartToken };
