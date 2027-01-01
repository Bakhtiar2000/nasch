import { baseApi, unwrap, withMessage } from "./base-api";
import type { BulkResult } from "../admin/bulk";

const cast = <T>() => unwrap as (r: unknown) => T;

type Meta = {
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
};

export type QuestionStatus = "PENDING" | "ANSWERED" | "HIDDEN";

/** One of the visitor's own questions still waiting for an answer. */
export interface MyQuestion {
  id: string;
  question: string;
  status: QuestionStatus;
  createdAt: string;
}

export interface AdminQuestion {
  id: string;
  question: string;
  answer: string | null;
  status: QuestionStatus;
  /** The customer's full name; null for an entry staff wrote. */
  askedBy: string | null;
  createdAt: string;
  answeredAt: string | null;
  updatedAt: string;
  product: { id: string; slug: string; name: string };
}

/**
 * Product questions (M-57, D-90). Answers share the "Reviews" tag: both are
 * customer content shown on the product page.
 */
export const questionApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    myQuestions: b.query<MyQuestion[], string>({
      query: (slug) => `/products/${encodeURIComponent(slug)}/questions/mine`,
      transformResponse: cast<MyQuestion[]>(),
      providesTags: ["Reviews"],
    }),
    askQuestion: b.mutation<MyQuestion, { slug: string; question: string }>({
      query: ({ slug, question }) => ({
        url: `/products/${encodeURIComponent(slug)}/questions`,
        method: "POST",
        body: { question },
      }),
      transformResponse: cast<MyQuestion>(),
      invalidatesTags: ["Reviews"],
    }),
    adminQuestions: b.query<
      { data: AdminQuestion[]; meta: Meta },
      { status: string; page: number; productId?: string }
    >({
      query: ({ status, page, productId }) => ({
        url: "/admin/questions",
        params: {
          pageNumber: page,
          ...(status ? { status } : {}),
          ...(productId ? { productId } : {}),
        },
      }),
      transformResponse: (r: { data: AdminQuestion[]; meta: Meta }) => ({
        data: r.data,
        meta: r.meta,
      }),
      providesTags: ["Reviews"],
    }),
    answerQuestion: b.mutation<
      { id: string; status: QuestionStatus },
      { id: string; answer: string }
    >({
      query: ({ id, answer }) => ({
        url: `/admin/questions/${id}/answer`,
        method: "POST",
        body: { answer },
      }),
      transformResponse: cast<{ id: string; status: QuestionStatus }>(),
      invalidatesTags: ["Reviews"],
    }),
    hideQuestion: b.mutation<{ id: string; status: QuestionStatus }, string>({
      query: (id) => ({ url: `/admin/questions/${id}/hide`, method: "POST" }),
      transformResponse: cast<{ id: string; status: QuestionStatus }>(),
      invalidatesTags: ["Reviews"],
    }),
    /** Several hidden at once (D-109); each is checked on its own. */
    bulkHideQuestions: b.mutation<
      BulkResult & { message: string | null },
      string[]
    >({
      // Notices (D-110): Shown as a problem when some were not changed.
      extraOptions: { notify: "errors" },
      query: (ids) => ({
        url: "/admin/questions/bulk-hide",
        method: "POST",
        body: { ids },
      }),
      transformResponse: withMessage<BulkResult>(),
      invalidatesTags: ["Reviews"],
    }),
    addFaq: b.mutation<
      { id: string; status: QuestionStatus },
      { productId: string; question: string; answer: string }
    >({
      query: (body) => ({ url: "/admin/questions", method: "POST", body }),
      transformResponse: cast<{ id: string; status: QuestionStatus }>(),
      invalidatesTags: ["Reviews"],
    }),
  }),
});

export const {
  useMyQuestionsQuery,
  useAskQuestionMutation,
  useAdminQuestionsQuery,
  useAnswerQuestionMutation,
  useHideQuestionMutation,
  useBulkHideQuestionsMutation,
  useAddFaqMutation,
} = questionApi;
