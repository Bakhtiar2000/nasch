import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

type Meta = {
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
};

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
}
export interface PurchaseRow {
  id: string;
  reference: string;
  invoiceNumber: string | null;
  receivedAt: string;
  totalCost: string;
  supplier: { id: string; name: string };
  _count: { items: number };
}
export interface PurchaseDetail extends Omit<PurchaseRow, "_count"> {
  notes: string | null;
  items: {
    id: string;
    variantId: string;
    sku: string;
    name: string;
    quantity: number;
    unitCost: string;
    lineCost: string;
    batch: { batchNumber: string | null; expiresOn: string | null } | null;
  }[];
}
export interface PurchaseLine {
  variantId: string;
  quantity: number;
  unitCost: string;
  batchNumber?: string;
  manufacturedOn?: string;
  expiresOn?: string;
}
export interface Lot {
  id: string;
  variantId: string;
  sku: string;
  name: string;
  batchNumber: string | null;
  manufacturedOn: string | null;
  expiresOn: string | null;
  daysLeft: number | null;
  expired: boolean;
  received: number;
  remaining: number;
}
export interface StockTakeRow {
  id: string;
  status: "OPEN" | "COMMITTED" | "CANCELLED";
  note: string | null;
  createdAt: string;
  committedAt: string | null;
  _count: { lines: number };
}
export interface StockTakeDetail extends Omit<StockTakeRow, "_count"> {
  lines: {
    id: string;
    variantId: string;
    sku: string;
    name: string;
    expected: number;
    counted: number | null;
    current: number;
    difference: number | null;
  }[];
}

export const stockApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    suppliers: b.query<Supplier[], void>({
      query: () => "/admin/suppliers",
      transformResponse: cast<Supplier[]>(),
      providesTags: ["Suppliers"],
    }),
    saveSupplier: b.mutation<
      Supplier,
      { id?: string; body: Omit<Supplier, "id"> }
    >({
      query: ({ id, body }) => ({
        url: id ? `/admin/suppliers/${id}` : "/admin/suppliers",
        method: id ? "PUT" : "POST",
        body,
      }),
      transformResponse: cast<Supplier>(),
      invalidatesTags: ["Suppliers"],
    }),
    purchases: b.query<{ data: PurchaseRow[]; meta: Meta }, number>({
      query: (pageNumber) => ({
        url: "/admin/purchases",
        params: { pageNumber },
      }),
      transformResponse: (r: { data: PurchaseRow[]; meta: Meta }) => ({
        data: r.data,
        meta: r.meta,
      }),
      providesTags: ["Purchases"],
    }),
    purchase: b.query<PurchaseDetail, string>({
      query: (id) => `/admin/purchases/${id}`,
      transformResponse: cast<PurchaseDetail>(),
      providesTags: ["Purchases"],
    }),
    receivePurchase: b.mutation<
      PurchaseDetail,
      {
        supplierId: string;
        invoiceNumber?: string;
        notes?: string;
        items: PurchaseLine[];
      }
    >({
      query: (body) => ({ url: "/admin/purchases", method: "POST", body }),
      transformResponse: cast<PurchaseDetail>(),
      invalidatesTags: ["Purchases", "Inventory", "Lots"],
    }),
    lots: b.query<Lot[], { expiringWithinDays?: number; variantId?: string }>({
      query: (params) => ({ url: "/admin/inventory/batches", params }),
      transformResponse: cast<Lot[]>(),
      providesTags: ["Lots"],
    }),
    writeOff: b.mutation<
      unknown,
      {
        id: string;
        quantity: number;
        type: "EXPIRY" | "DAMAGE";
        reason: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/inventory/batches/${id}/write-off`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Lots", "Inventory"],
    }),
    stockTakes: b.query<StockTakeRow[], void>({
      query: () => "/admin/stock-takes",
      transformResponse: cast<StockTakeRow[]>(),
      providesTags: ["StockTakes"],
    }),
    stockTake: b.query<StockTakeDetail, string>({
      query: (id) => `/admin/stock-takes/${id}`,
      transformResponse: cast<StockTakeDetail>(),
      providesTags: ["StockTakes"],
    }),
    openStockTake: b.mutation<
      StockTakeDetail,
      { note?: string; variantIds?: string[] }
    >({
      query: (body) => ({ url: "/admin/stock-takes", method: "POST", body }),
      transformResponse: cast<StockTakeDetail>(),
      invalidatesTags: ["StockTakes"],
    }),
    recordCounts: b.mutation<
      StockTakeDetail,
      { id: string; lines: { variantId: string; counted: number }[] }
    >({
      query: ({ id, lines }) => ({
        url: `/admin/stock-takes/${id}/counts`,
        method: "PUT",
        body: { lines },
      }),
      transformResponse: cast<StockTakeDetail>(),
      invalidatesTags: ["StockTakes"],
    }),
    stockTakeAction: b.mutation<
      StockTakeDetail,
      { id: string; action: "commit" | "cancel" }
    >({
      query: ({ id, action }) => ({
        url: `/admin/stock-takes/${id}/${action}`,
        method: "POST",
        body: {},
      }),
      transformResponse: cast<StockTakeDetail>(),
      invalidatesTags: ["StockTakes", "Inventory", "Lots"],
    }),
  }),
});

export const {
  useSuppliersQuery,
  useSaveSupplierMutation,
  usePurchasesQuery,
  usePurchaseQuery,
  useReceivePurchaseMutation,
  useLotsQuery,
  useWriteOffMutation,
  useStockTakesQuery,
  useStockTakeQuery,
  useOpenStockTakeMutation,
  useRecordCountsMutation,
  useStockTakeActionMutation,
} = stockApi;
