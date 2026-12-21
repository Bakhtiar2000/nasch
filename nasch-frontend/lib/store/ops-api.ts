import { baseApi, unwrap } from "./base-api";
import type { OrderView } from "../cart/types";

const cast = <T>() => unwrap as (r: unknown) => T;

type Meta = {
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
};

export interface AdminOrder extends OrderView {
  customerEmail: string | null;
  notes: string | null;
  nextStatuses?: string[];
  events: {
    id?: string;
    type: string;
    fromStatus: string | null;
    toStatus: string | null;
    actorType?: string;
    note?: string | null;
    createdAt: string;
  }[];
}
export interface Coupon {
  id: string;
  code: string;
  type: "PERCENT" | "FIXED" | "FREE_DELIVERY";
  value: string;
  minSubtotal: string | null;
  maxDiscount: string | null;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  usedCount: number;
  perCustomerLimit: number | null;
  isActive: boolean;
}
export interface ShippingRate {
  id: string;
  scope: "DEFAULT" | "DIVISION" | "DISTRICT" | "THANA";
  divisionId: string | null;
  districtId: string | null;
  thanaId: string | null;
  fee: string;
  extraPerKg: string;
  freeOverSubtotal: string | null;
  isActive: boolean;
}
export interface StockRow {
  variantId: string;
  sku: string;
  slug: string;
  name: string;
  stock: number;
  lowStockThreshold: number;
  isLow: boolean;
}

export const opsApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    adminOrders: b.query<
      { data: AdminOrder[]; meta: Meta },
      { page: number; status?: string; q?: string }
    >({
      query: ({ page, status, q }) => {
        const p = new URLSearchParams({
          pageNumber: String(page),
          pageSize: "20",
        });
        if (status) p.set("status", status);
        if (q) p.set("searchTerm", q);
        return `/admin/orders?${p}`;
      },
      transformResponse: (r: { data: AdminOrder[]; meta: Meta }) => ({
        data: r.data,
        meta: r.meta,
      }),
      providesTags: ["Orders"],
    }),
    adminOrder: b.query<AdminOrder, string>({
      query: (id) => `/admin/orders/${id}`,
      transformResponse: cast<AdminOrder>(),
      providesTags: ["Orders"],
    }),
    changeOrderStatus: b.mutation<
      AdminOrder,
      { id: string; status: string; note?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/orders/${id}/status`,
        method: "PATCH",
        body,
      }),
      transformResponse: cast<AdminOrder>(),
      invalidatesTags: ["Orders"],
    }),
    recordCash: b.mutation<AdminOrder, { id: string; reference: string }>({
      query: ({ id, reference }) => ({
        url: `/admin/orders/${id}/cash`,
        method: "POST",
        body: { reference },
      }),
      transformResponse: cast<AdminOrder>(),
      invalidatesTags: ["Orders"],
    }),
    coupons: b.query<Coupon[], void>({
      query: () => "/admin/coupons",
      transformResponse: cast<Coupon[]>(),
      providesTags: ["Coupons"],
    }),
    saveCoupon: b.mutation<unknown, { id?: string; body: unknown }>({
      query: ({ id, body }) => ({
        url: id ? `/admin/coupons/${id}` : "/admin/coupons",
        method: id ? "PUT" : "POST",
        body,
      }),
      invalidatesTags: ["Coupons"],
    }),
    shippingRates: b.query<ShippingRate[], void>({
      query: () => "/admin/shipping-rates",
      transformResponse: cast<ShippingRate[]>(),
      providesTags: ["Shipping"],
    }),
    saveShippingRate: b.mutation<unknown, { id?: string; body: unknown }>({
      query: ({ id, body }) => ({
        url: id ? `/admin/shipping-rates/${id}` : "/admin/shipping-rates",
        method: id ? "PUT" : "POST",
        body,
      }),
      invalidatesTags: ["Shipping"],
    }),
    deleteShippingRate: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/shipping-rates/${id}`, method: "DELETE" }),
      invalidatesTags: ["Shipping"],
    }),
    inventory: b.query<StockRow[], boolean>({
      query: (low) => `/admin/inventory?low=${low}`,
      transformResponse: cast<StockRow[]>(),
      providesTags: ["Inventory"],
    }),
    adjustStock: b.mutation<
      unknown,
      { variantId: string; expected: number; delta: number; reason: string }
    >({
      query: ({ variantId, ...body }) => ({
        url: `/admin/inventory/${variantId}/adjust`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Inventory"],
    }),
  }),
});

export const {
  useAdminOrdersQuery,
  useAdminOrderQuery,
  useChangeOrderStatusMutation,
  useRecordCashMutation,
  useCouponsQuery,
  useSaveCouponMutation,
  useShippingRatesQuery,
  useSaveShippingRateMutation,
  useDeleteShippingRateMutation,
  useInventoryQuery,
  useAdjustStockMutation,
} = opsApi;
