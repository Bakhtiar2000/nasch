import { baseApi, unwrap, withMessage } from "./base-api";
import type { OrderView, ReturnView } from "../cart/types";
import {
  filterQuery,
  type OrderFilter,
  type OrderSort,
} from "../admin/order-filters";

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
  /** On hold (D-57): staff only, never in the customer's view. */
  holdReason?: string | null;
  heldAt?: string | null;
  canHold?: boolean;
  /** Risk score for a cash order (D-91), with its reasons; staff only. */
  riskScore?: number | null;
  riskReasons?: { points: number; text: string }[] | null;
  /** Which of its phone, address and browser are blocked (D-92). */
  blocked?: { id: string; kind: "PHONE" | "ADDRESS" | "DEVICE" }[];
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
/** A blocklist entry (D-92); a browser's key is never sent, only its label. */
export interface BlockedContact {
  id: string;
  kind: "PHONE" | "ADDRESS" | "DEVICE";
  label: string;
  reason: string;
  orderId: string | null;
  createdAt: string;
}

export interface AdminReturn extends ReturnView {
  order: { orderNumber: string; customerName: string; status: string };
}
export interface AdminReturnDetail extends ReturnView {
  order: Omit<OrderView, "shippingAddress" | "events">;
  refundDue: string;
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

export interface CapacityRule {
  id: string;
  name: string;
  scope: "PRODUCT" | "PRODUCT_TYPE" | "CATEGORY";
  productId: string | null;
  productTypeId: string | null;
  categoryId: string | null;
  dailyMax: number;
  isActive: boolean;
}
export interface Blackout {
  id: string;
  date: string;
  reason: string;
}

export const opsApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    adminOrders: b.query<
      { data: AdminOrder[]; meta: Meta },
      { page: number; filter: OrderFilter; sort?: OrderSort }
    >({
      query: ({ page, filter, sort }) =>
        `/admin/orders?${filterQuery(filter, page, 20, sort)}`,
      transformResponse: (r: { data: AdminOrder[]; meta: Meta }) => ({
        data: r.data,
        meta: r.meta,
      }),
      providesTags: ["Orders"],
    }),
    // Saved queues (D-59): counts are live, so they refresh with the orders.
    orderQueues: b.query<OrderQueue[], void>({
      query: () => "/admin/order-queues",
      transformResponse: (r) => unwrap(r) as OrderQueue[],
      providesTags: ["OrderQueues", "Orders"],
    }),
    saveOrderQueue: b.mutation<
      OrderQueue,
      { name: string; filters: OrderFilter }
    >({
      query: (body) => ({ url: "/admin/order-queues", method: "POST", body }),
      transformResponse: (r) => unwrap(r) as OrderQueue,
      invalidatesTags: ["OrderQueues"],
    }),
    deleteOrderQueue: b.mutation<{ id: string }, string>({
      query: (id) => ({ url: `/admin/order-queues/${id}`, method: "DELETE" }),
      transformResponse: (r) => unwrap(r) as { id: string },
      invalidatesTags: ["OrderQueues"],
    }),
    adminDistricts: b.query<AdminDistrict[], void>({
      query: () => "/locations/admin/districts",
      transformResponse: (r) => unwrap(r) as AdminDistrict[],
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
    blocklist: b.query<
      { data: BlockedContact[]; meta: Meta },
      { page: number; searchTerm?: string }
    >({
      query: ({ page, searchTerm }) => ({
        url: "/admin/blocklist",
        params: { pageNumber: page, ...(searchTerm ? { searchTerm } : {}) },
      }),
      transformResponse: (r: { data: BlockedContact[]; meta: Meta }) => ({
        data: r.data,
        meta: r.meta,
      }),
      providesTags: ["Orders"],
    }),
    blockPhone: b.mutation<BlockedContact, { phone: string; reason: string }>({
      query: (body) => ({ url: "/admin/blocklist", method: "POST", body }),
      transformResponse: cast<BlockedContact>(),
      invalidatesTags: ["Orders"],
    }),
    blockFromOrder: b.mutation<
      BlockedContact[],
      { id: string; kinds: string[]; reason: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/orders/${id}/block`,
        method: "POST",
        body,
      }),
      transformResponse: cast<BlockedContact[]>(),
      invalidatesTags: ["Orders"],
    }),
    unblock: b.mutation<{ id: string }, string>({
      query: (id) => ({ url: `/admin/blocklist/${id}`, method: "DELETE" }),
      transformResponse: cast<{ id: string }>(),
      invalidatesTags: ["Orders"],
    }),
    holdOrder: b.mutation<AdminOrder, { id: string; reason: string }>({
      query: ({ id, reason }) => ({
        url: `/admin/orders/${id}/hold`,
        method: "POST",
        body: { reason },
      }),
      transformResponse: cast<AdminOrder>(),
      invalidatesTags: ["Orders"],
    }),
    releaseHold: b.mutation<AdminOrder, { id: string; note?: string }>({
      query: ({ id, note }) => ({
        url: `/admin/orders/${id}/release`,
        method: "POST",
        body: note ? { note } : {},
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
    capacityRules: b.query<CapacityRule[], void>({
      query: () => "/admin/capacity-rules",
      transformResponse: cast<CapacityRule[]>(),
      providesTags: ["Capacity"],
    }),
    saveCapacityRule: b.mutation<unknown, { id?: string; body: unknown }>({
      query: ({ id, body }) => ({
        url: id ? `/admin/capacity-rules/${id}` : "/admin/capacity-rules",
        method: id ? "PUT" : "POST",
        body,
      }),
      invalidatesTags: ["Capacity"],
    }),
    blackouts: b.query<Blackout[], void>({
      query: () => "/admin/blackout-dates",
      transformResponse: cast<Blackout[]>(),
      providesTags: ["Capacity"],
    }),
    addBlackout: b.mutation<unknown, { date: string; reason: string }>({
      query: (body) => ({ url: "/admin/blackout-dates", method: "POST", body }),
      invalidatesTags: ["Capacity"],
    }),
    removeBlackout: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/blackout-dates/${id}`, method: "DELETE" }),
      invalidatesTags: ["Capacity"],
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
    inventory: b.query<StockRow[], { low: boolean; q: string }>({
      query: ({ low, q }) => ({
        url: "/admin/inventory",
        params: { low: String(low), ...(q.trim() ? { q: q.trim() } : {}) },
      }),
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
    returns: b.query<AdminReturn[], string>({
      query: (status) => ({
        url: "/admin/returns",
        params: status ? { status } : {},
      }),
      transformResponse: cast<AdminReturn[]>(),
      providesTags: ["Returns"],
    }),
    adminReturn: b.query<AdminReturnDetail, string>({
      query: (id) => `/admin/returns/${id}`,
      transformResponse: cast<AdminReturnDetail>(),
      providesTags: ["Returns"],
    }),
    openStaffReturn: b.mutation<
      ReturnView,
      {
        orderId: string;
        body: {
          reason: string;
          note?: string;
          items: { orderItemId: string; quantity: number }[];
        };
      }
    >({
      query: ({ orderId, body }) => ({
        url: `/admin/orders/${orderId}/returns`,
        method: "POST",
        body,
      }),
      transformResponse: cast<ReturnView>(),
      invalidatesTags: ["Returns", "Orders"],
    }),
    returnAction: b.mutation<
      AdminReturnDetail,
      {
        id: string;
        action: "approve" | "reject" | "receive" | "complete";
        body: object;
      }
    >({
      query: ({ id, action, body }) => ({
        url: `/admin/returns/${id}/${action}`,
        method: "POST",
        body,
      }),
      transformResponse: cast<AdminReturnDetail>(),
      invalidatesTags: ["Returns", "Orders", "Inventory"],
    }),
    addOrderNote: b.mutation<AdminOrder, { id: string; note: string }>({
      query: ({ id, note }) => ({
        url: `/admin/orders/${id}/notes`,
        method: "POST",
        body: { note },
      }),
      transformResponse: cast<AdminOrder>(),
      invalidatesTags: ["Orders"],
    }),
    bulkStatus: b.mutation<
      {
        updated: number;
        failed: number;
        results: { id: string; ok: boolean; message?: string }[];
        message: string | null;
      },
      { ids: string[]; status: string; note?: string }
    >({
      // Notices (D-110): Shown as a problem when some were not moved.
      extraOptions: { notify: "errors" },
      query: (body) => ({
        url: "/admin/orders/bulk-status",
        method: "POST",
        body,
      }),
      transformResponse: withMessage<{
        updated: number;
        failed: number;
        results: { id: string; ok: boolean; message?: string }[];
      }>(),
      invalidatesTags: ["Orders"],
    }),
    /** CSV text; the caller saves it as a file. */
    exportOrders: b.mutation<
      string,
      { from: string; to: string; status?: string }
    >({
      query: (params) => ({
        url: "/admin/orders/export",
        method: "GET",
        params,
        responseHandler: "text",
      }),
    }),
  }),
});

export interface OrderQueue {
  id: string;
  name: string;
  filters: OrderFilter;
  /** Null when its stored filters no longer apply. */
  count: number | null;
  problem: string | null;
}

export interface AdminDistrict {
  id: string;
  name: string;
  nameBn: string | null;
  isActive: boolean;
  division: string;
}

export const {
  useAdminDistrictsQuery,
  useOrderQueuesQuery,
  useSaveOrderQueueMutation,
  useDeleteOrderQueueMutation,
  useAdminOrdersQuery,
  useAdminOrderQuery,
  useChangeOrderStatusMutation,
  useRecordCashMutation,
  useHoldOrderMutation,
  useBlocklistQuery,
  useBlockPhoneMutation,
  useBlockFromOrderMutation,
  useUnblockMutation,
  useReleaseHoldMutation,
  useCouponsQuery,
  useCapacityRulesQuery,
  useSaveCapacityRuleMutation,
  useBlackoutsQuery,
  useAddBlackoutMutation,
  useRemoveBlackoutMutation,
  useSaveCouponMutation,
  useShippingRatesQuery,
  useSaveShippingRateMutation,
  useDeleteShippingRateMutation,
  useInventoryQuery,
  useAdjustStockMutation,
  useReturnsQuery,
  useAdminReturnQuery,
  useOpenStaffReturnMutation,
  useReturnActionMutation,
  useAddOrderNoteMutation,
  useBulkStatusMutation,
  useExportOrdersMutation,
} = opsApi;
