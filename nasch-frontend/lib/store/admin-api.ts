import { baseApi, unwrap } from "./base-api";
import type {
  AdminCategory,
  AdminCollection,
  AdminProductRow,
  Attribute,
  ProductType,
} from "../admin/types";

type Meta = {
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
};
const cast = <T>() => unwrap as (r: unknown) => T;

export const adminApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    adminProducts: b.query<
      { data: AdminProductRow[]; meta: Meta },
      { page: number; q?: string; status?: string }
    >({
      query: ({ page, q, status }) => {
        const p = new URLSearchParams({
          pageNumber: String(page),
          pageSize: "20",
        });
        if (q) p.set("searchTerm", q);
        if (status) p.set("status", status);
        return `/admin/products?${p}`;
      },
      transformResponse: (r: { data: AdminProductRow[]; meta: Meta }) => ({
        data: r.data,
        meta: r.meta,
      }),
      providesTags: ["Products"],
    }),
    adminProduct: b.query<unknown, string>({
      query: (id) => `/admin/products/${id}`,
      transformResponse: cast<unknown>(),
      providesTags: (_r, _e, id) => [{ type: "Products", id }],
    }),
    saveProduct: b.mutation<{ id: string }, { id?: string; body: unknown }>({
      query: ({ id, body }) => ({
        url: id ? `/admin/products/${id}` : "/admin/products",
        method: id ? "PUT" : "POST",
        body,
      }),
      transformResponse: cast<{ id: string }>(),
      invalidatesTags: ["Products"],
    }),
    archiveProduct: b.mutation<void, string>({
      query: (id) => ({ url: `/admin/products/${id}`, method: "DELETE" }),
      invalidatesTags: ["Products"],
    }),

    adminCategories: b.query<AdminCategory[], void>({
      query: () => "/admin/categories",
      transformResponse: cast<AdminCategory[]>(),
      providesTags: ["Categories"],
    }),
    saveCategory: b.mutation<unknown, { id?: string; body: unknown }>({
      query: ({ id, body }) => ({
        url: id ? `/admin/categories/${id}` : "/admin/categories",
        method: id ? "PATCH" : "POST",
        body,
      }),
      invalidatesTags: ["Categories"],
    }),
    deleteCategory: b.mutation<void, string>({
      query: (id) => ({ url: `/admin/categories/${id}`, method: "DELETE" }),
      invalidatesTags: ["Categories"],
    }),

    adminCollections: b.query<AdminCollection[], void>({
      query: () => "/admin/collections",
      transformResponse: cast<AdminCollection[]>(),
      providesTags: ["Collections"],
    }),
    saveCollection: b.mutation<unknown, { id?: string; body: unknown }>({
      query: ({ id, body }) => ({
        url: id ? `/admin/collections/${id}` : "/admin/collections",
        method: id ? "PUT" : "POST",
        body,
      }),
      invalidatesTags: ["Collections"],
    }),
    deleteCollection: b.mutation<void, string>({
      query: (id) => ({ url: `/admin/collections/${id}`, method: "DELETE" }),
      invalidatesTags: ["Collections"],
    }),

    attributes: b.query<Attribute[], void>({
      query: () => "/admin/attributes",
      transformResponse: cast<Attribute[]>(),
      providesTags: ["Attributes"],
    }),
    createAttribute: b.mutation<unknown, unknown>({
      query: (body) => ({ url: "/admin/attributes", method: "POST", body }),
      invalidatesTags: ["Attributes", "ProductTypes"],
    }),
    addOption: b.mutation<unknown, { attributeId: string; body: unknown }>({
      query: ({ attributeId, body }) => ({
        url: `/admin/attributes/${attributeId}/options`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Attributes", "ProductTypes"],
    }),
    productTypes: b.query<ProductType[], void>({
      query: () => "/admin/product-types",
      transformResponse: cast<ProductType[]>(),
      providesTags: ["ProductTypes"],
    }),
    saveProductType: b.mutation<unknown, { id?: string; body: unknown }>({
      query: ({ id, body }) => ({
        url: id ? `/admin/product-types/${id}` : "/admin/product-types",
        method: id ? "PUT" : "POST",
        body,
      }),
      invalidatesTags: ["ProductTypes"],
    }),

    uploadImage: b.mutation<{ url: string }, File>({
      query: (file) => {
        const body = new FormData();
        body.append("file", file);
        return { url: "/uploads/image", method: "POST", body };
      },
      transformResponse: cast<{ url: string }>(),
    }),
  }),
});

export const {
  useAdminProductsQuery,
  useAdminProductQuery,
  useSaveProductMutation,
  useArchiveProductMutation,
  useAdminCategoriesQuery,
  useSaveCategoryMutation,
  useDeleteCategoryMutation,
  useAdminCollectionsQuery,
  useSaveCollectionMutation,
  useDeleteCollectionMutation,
  useAttributesQuery,
  useCreateAttributeMutation,
  useAddOptionMutation,
  useProductTypesQuery,
  useSaveProductTypeMutation,
  useUploadImageMutation,
} = adminApi;
