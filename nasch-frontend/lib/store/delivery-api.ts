import type { DeliveryPromise } from "@/lib/delivery-promise";
import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

/** The product page's delivery line (M-69, D-101). It follows the clock: never kept long. */
export const deliveryApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    deliveryPromise: b.query<
      DeliveryPromise,
      { slug: string; variantId: string }
    >({
      query: ({ slug, variantId }) => ({
        url: `/products/${encodeURIComponent(slug)}/delivery`,
        params: { variantId },
      }),
      transformResponse: cast<DeliveryPromise>(),
      keepUnusedDataFor: 60,
    }),
  }),
});

export const { useDeliveryPromiseQuery } = deliveryApi;
