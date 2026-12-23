import type { CustomerFilter, Segment } from "@/lib/admin/customers";
import { customerParams } from "@/lib/admin/customers";
import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

type Meta = {
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
};

export interface CustomerTag {
  id: string;
  name: string;
}

export interface CustomerRow {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  joinedAt: string;
  orders: number;
  lastOrderAt: string | null;
  spent: string;
  segments: Segment[];
  tags: CustomerTag[];
}

export interface CustomerDetail extends CustomerRow {
  locale: string;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  lastActiveAt: string | null;
  addresses: number;
  reviews: number;
  wishlist: number;
  marketing: {
    email: { address: string; verified: boolean; granted: boolean } | null;
    sms: { phone: string; verified: boolean; granted: boolean } | null;
  };
  recentOrders: {
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    total: string;
    currency: string;
    placedAt: string;
  }[];
}

export const customerApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    customers: b.query<
      { rows: CustomerRow[]; counts: Record<string, number>; meta: Meta },
      CustomerFilter
    >({
      query: (f) => ({ url: "/admin/customers", params: customerParams(f) }),
      transformResponse: (r: {
        data: { rows: CustomerRow[]; counts: Record<string, number> };
        meta: Meta;
      }) => ({ ...r.data, meta: r.meta }),
      providesTags: ["Customers"],
    }),
    customer: b.query<CustomerDetail, string>({
      query: (id) => `/admin/customers/${id}`,
      transformResponse: cast<CustomerDetail>(),
      providesTags: ["Customers"],
    }),
    exportCustomers: b.mutation<string, Omit<CustomerFilter, "page">>({
      query: (f) => ({
        url: "/admin/customers/export",
        method: "GET",
        params: customerParams(f),
        responseHandler: "text",
      }),
    }),
    customerTags: b.query<(CustomerTag & { customers: number })[], void>({
      query: () => "/admin/customer-tags",
      transformResponse: cast<(CustomerTag & { customers: number })[]>(),
      providesTags: ["Customers"],
    }),
    createCustomerTag: b.mutation<CustomerTag, string>({
      query: (name) => ({
        url: "/admin/customer-tags",
        method: "POST",
        body: { name },
      }),
      transformResponse: cast<CustomerTag>(),
      invalidatesTags: ["Customers"],
    }),
    deleteCustomerTag: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/customer-tags/${id}`, method: "DELETE" }),
      invalidatesTags: ["Customers"],
    }),
    setCustomerTag: b.mutation<
      CustomerTag[],
      { customerId: string; tagId: string; on: boolean }
    >({
      query: ({ customerId, tagId, on }) => ({
        url: `/admin/customers/${customerId}/tags/${tagId}`,
        method: on ? "PUT" : "DELETE",
      }),
      transformResponse: cast<CustomerTag[]>(),
      invalidatesTags: ["Customers"],
    }),
  }),
});

export const {
  useCustomersQuery,
  useCustomerQuery,
  useExportCustomersMutation,
  useCustomerTagsQuery,
  useCreateCustomerTagMutation,
  useDeleteCustomerTagMutation,
  useSetCustomerTagMutation,
} = customerApi;
