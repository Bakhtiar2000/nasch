import { baseApi, unwrap, withMessage } from "./base-api";
import type { BulkResult } from "../admin/bulk";
import type { MyReview, PublicReview, ReviewSummary } from "../catalogue/types";

const cast = <T>() => unwrap as (r: unknown) => T;

type Meta = {
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
};

export interface AdminReview {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  locale: string;
  status: MyReview["status"];
  decisionNote: string | null;
  verified: boolean;
  author: string;
  orderId: string | null;
  createdAt: string;
  product: { slug: string; name: string };
}

export const reviewApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    /** Later pages of the public list; the first page is rendered on the server. */
    productReviews: b.query<
      { reviews: PublicReview[]; summary: ReviewSummary; meta: Meta },
      { slug: string; page: number }
    >({
      query: ({ slug, page }) => ({
        url: `/products/${encodeURIComponent(slug)}/reviews`,
        params: { pageNumber: page },
      }),
      transformResponse: (r: {
        data: { reviews: PublicReview[]; summary: ReviewSummary };
        meta: Meta;
      }) => ({ ...r.data, meta: r.meta }),
      providesTags: ["Reviews"],
    }),
    myReview: b.query<MyReview | null, string>({
      query: (slug) => `/products/${encodeURIComponent(slug)}/reviews/mine`,
      transformResponse: cast<MyReview | null>(),
      providesTags: ["Reviews"],
    }),
    writeReview: b.mutation<
      MyReview,
      {
        slug: string;
        body: { rating: number; title?: string; body: string };
      }
    >({
      query: ({ slug, body }) => ({
        url: `/products/${encodeURIComponent(slug)}/reviews`,
        method: "POST",
        body,
      }),
      transformResponse: cast<MyReview>(),
      invalidatesTags: ["Reviews"],
    }),
    adminReviews: b.query<
      { data: AdminReview[]; meta: Meta },
      { status: string; page: number }
    >({
      query: ({ status, page }) => ({
        url: "/admin/reviews",
        params: { pageNumber: page, ...(status ? { status } : {}) },
      }),
      transformResponse: (r: { data: AdminReview[]; meta: Meta }) => ({
        data: r.data,
        meta: r.meta,
      }),
      providesTags: ["Reviews"],
    }),
    moderateReview: b.mutation<
      { id: string; status: string },
      { id: string; status: string; note?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/reviews/${id}/moderate`,
        method: "POST",
        body,
      }),
      transformResponse: cast<{ id: string; status: string }>(),
      invalidatesTags: ["Reviews", "Products"],
    }),
    /** Several at once (D-109); each goes through the one-review rules. */
    bulkModerateReviews: b.mutation<
      BulkResult & { message: string | null },
      { ids: string[]; status: "APPROVED" | "REJECTED"; note?: string }
    >({
      // Notices (D-110): Shown as a problem when some were not changed.
      extraOptions: { notify: "errors" },
      query: (body) => ({
        url: "/admin/reviews/bulk-moderate",
        method: "POST",
        body,
      }),
      transformResponse: withMessage<BulkResult>(),
      invalidatesTags: ["Reviews", "Products"],
    }),
  }),
});

export const {
  useProductReviewsQuery,
  useMyReviewQuery,
  useWriteReviewMutation,
  useAdminReviewsQuery,
  useModerateReviewMutation,
  useBulkModerateReviewsMutation,
} = reviewApi;
