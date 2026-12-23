import type { toCampaignBody } from "@/lib/admin/campaigns";
import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

export type CampaignState = "OFF" | "SCHEDULED" | "RUNNING" | "ENDED";

export interface Campaign {
  id: string;
  name: string;
  discountType: "PERCENT" | "FIXED";
  discountValue: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  state: CampaignState;
  collection: {
    id: string;
    slug: string;
    name: string;
    products: number;
    visible: boolean;
  };
  sold: { units: number; orders: number };
  updatedAt: string;
}

type Body = ReturnType<typeof toCampaignBody>;

export const campaignApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    campaigns: b.query<Campaign[], void>({
      query: () => "/admin/campaigns",
      transformResponse: cast<Campaign[]>(),
      providesTags: ["Campaigns"],
    }),
    createCampaign: b.mutation<Campaign, Body>({
      query: (body) => ({ url: "/admin/campaigns", method: "POST", body }),
      transformResponse: cast<Campaign>(),
      invalidatesTags: ["Campaigns"],
    }),
    updateCampaign: b.mutation<Campaign, { id: string; body: Partial<Body> }>({
      query: ({ id, body }) => ({
        url: `/admin/campaigns/${id}`,
        method: "PATCH",
        body,
      }),
      transformResponse: cast<Campaign>(),
      invalidatesTags: ["Campaigns"],
    }),
    deleteCampaign: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/campaigns/${id}`, method: "DELETE" }),
      invalidatesTags: ["Campaigns"],
    }),
  }),
});

export const {
  useCampaignsQuery,
  useCreateCampaignMutation,
  useUpdateCampaignMutation,
  useDeleteCampaignMutation,
} = campaignApi;
