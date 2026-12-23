import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

type Meta = {
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
};

export type LeadStatus =
  "NEW" | "CONTACTED" | "QUALIFIED" | "CONVERTED" | "LOST";

export interface Lead {
  id: string;
  number: number;
  reference: string;
  source: string;
  topic: string;
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  message: string;
  eventDate: string | null;
  quantity: number | null;
  budget: string | null;
  status: LeadStatus;
  assignedToId: string | null;
  assignedTo: { id: string; fullName: string } | null;
  nextFollowUpAt: string | null;
  lostReason: string | null;
  overdue: boolean;
  createdAt: string;
}

export interface LeadDetail extends Lead {
  order: {
    id: string;
    orderNumber: string;
    status: string;
    total: string;
  } | null;
  nextStatuses: LeadStatus[];
  canConvert: boolean;
  activities: {
    id: string;
    type: string;
    note: string | null;
    fromStatus: LeadStatus | null;
    toStatus: LeadStatus | null;
    actor: string | null;
    createdAt: string;
  }[];
}

export interface LeadFilter {
  status?: string;
  scope?: "open";
  mine?: boolean;
  overdue?: boolean;
  q?: string;
  page: number;
}

export interface Subscriber {
  id: string;
  email: string;
  locale: string;
  status: "PENDING" | "CONFIRMED" | "UNSUBSCRIBED";
  confirmedAt: string | null;
  unsubscribedAt: string | null;
  createdAt: string;
}

export const leadApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    newsletter: b.query<
      { rows: Subscriber[]; counts: Record<string, number>; meta: Meta },
      { status: string; page: number }
    >({
      query: ({ status, page }) => ({
        url: "/admin/newsletter",
        params: { pageNumber: page, ...(status ? { status } : {}) },
      }),
      transformResponse: (r: {
        data: { rows: Subscriber[]; counts: Record<string, number> };
        meta: Meta;
      }) => ({ ...r.data, meta: r.meta }),
    }),
    exportNewsletter: b.mutation<string, void>({
      query: () => ({
        url: "/admin/newsletter/export",
        method: "GET",
        responseHandler: "text",
      }),
    }),
    leads: b.query<{ data: Lead[]; meta: Meta }, LeadFilter>({
      query: ({ page, mine, overdue, ...f }) => ({
        url: "/admin/leads",
        params: {
          pageNumber: page,
          ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)),
          ...(mine ? { mine: "true" } : {}),
          ...(overdue ? { overdue: "true" } : {}),
        },
      }),
      transformResponse: (r: { data: Lead[]; meta: Meta }) => ({
        data: r.data,
        meta: r.meta,
      }),
      providesTags: ["Leads"],
    }),
    leadSummary: b.query<{ new: number; overdue: number; mine: number }, void>({
      query: () => "/admin/leads/summary",
      transformResponse: cast<{ new: number; overdue: number; mine: number }>(),
      providesTags: ["Leads"],
    }),
    lead: b.query<LeadDetail, string>({
      query: (id) => `/admin/leads/${id}`,
      transformResponse: cast<LeadDetail>(),
      providesTags: ["Leads"],
    }),
    leadAssignees: b.query<{ id: string; fullName: string }[], void>({
      query: () => "/admin/leads/assignees",
      transformResponse: cast<{ id: string; fullName: string }[]>(),
    }),
    createLead: b.mutation<LeadDetail, Record<string, unknown>>({
      query: (body) => ({ url: "/admin/leads", method: "POST", body }),
      transformResponse: cast<LeadDetail>(),
      invalidatesTags: ["Leads"],
    }),
    leadAction: b.mutation<
      LeadDetail,
      {
        id: string;
        action: "status" | "assign" | "notes" | "convert";
        body: Record<string, unknown>;
      }
    >({
      query: ({ id, action, body }) => ({
        url: `/admin/leads/${id}/${action}`,
        method: action === "status" ? "PATCH" : "POST",
        body,
      }),
      transformResponse: cast<LeadDetail>(),
      invalidatesTags: ["Leads"],
    }),
  }),
});

export const {
  useNewsletterQuery,
  useExportNewsletterMutation,
  useLeadsQuery,
  useLeadSummaryQuery,
  useLeadQuery,
  useLeadAssigneesQuery,
  useCreateLeadMutation,
  useLeadActionMutation,
} = leadApi;
