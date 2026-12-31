import type { ProductCard, ProductDetail } from "../catalogue/types";
import { baseApi, unwrap } from "./base-api";

/** Console order entry (M-66, D-97). */
export const staffOrderApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    /** The public catalogue search: what a shopper could buy right now. */
    catalogueSearch: b.query<ProductCard[], string>({
      query: (q) => ({ url: "/products", params: { q, pageSize: 10 } }),
      transformResponse: unwrap as (r: unknown) => ProductCard[],
    }),
    catalogueProduct: b.query<ProductDetail, string>({
      query: (slug) => `/products/${encodeURIComponent(slug)}`,
      transformResponse: unwrap as (r: unknown) => ProductDetail,
    }),
    enterOrder: b.mutation<
      { id: string; orderNumber: string },
      { body: Record<string, unknown>; key: string }
    >({
      query: ({ body, key }) => ({
        url: "/admin/orders",
        method: "POST",
        headers: { "idempotency-key": key },
        body,
      }),
      transformResponse: unwrap as (r: unknown) => {
        id: string;
        orderNumber: string;
      },
      invalidatesTags: ["Orders"],
    }),
  }),
});

export const {
  useCatalogueSearchQuery,
  useCatalogueProductQuery,
  useEnterOrderMutation,
} = staffOrderApi;
