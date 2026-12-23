import type { Block } from "@/lib/content/types";
import type { ContentState } from "@/lib/admin/content";
import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

export interface ContentItem {
  id: string;
  kind: "PAGE" | "POST";
  slug: string;
  state: ContentState;
  publishAt: string | null;
  showInFooter: boolean;
  titleBn: string;
  titleEn: string;
  summaryBn: string | null;
  summaryEn: string | null;
  coverUrl: string | null;
  updatedAt: string;
}

export interface ContentFull extends ContentItem {
  blocksBn: Block[];
  blocksEn: Block[];
}

export type BannerState = "OFF" | "SCHEDULED" | "LIVE" | "ENDED";

export interface Banner {
  id: string;
  placement: "HERO" | "PROMO";
  titleBn: string;
  titleEn: string;
  textBn: string | null;
  textEn: string | null;
  ctaBn: string | null;
  ctaEn: string | null;
  href: string | null;
  imageUrl: string | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  sortOrder: number;
  state: BannerState;
}

export interface HomeSection {
  key: string;
  sortOrder: number;
  isActive: boolean;
}

export type MenuName = "header" | "footer";

export interface MenuItem {
  labelBn: string;
  labelEn: string;
  href: string;
}

export interface Redirect {
  id: string;
  fromPath: string;
  toPath: string;
  permanent: boolean;
  createdAt: string;
}

type Body = Record<string, unknown>;

export const contentApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    contentList: b.query<ContentItem[], "PAGE" | "POST">({
      query: (kind) => ({ url: "/admin/content", params: { kind } }),
      transformResponse: cast<ContentItem[]>(),
      providesTags: ["Content"],
    }),
    contentOne: b.query<ContentFull, string>({
      query: (id) => `/admin/content/${id}`,
      transformResponse: cast<ContentFull>(),
      providesTags: ["Content"],
    }),
    createContent: b.mutation<ContentFull, Body>({
      query: (body) => ({ url: "/admin/content", method: "POST", body }),
      transformResponse: cast<ContentFull>(),
      invalidatesTags: ["Content"],
    }),
    updateContent: b.mutation<ContentFull, { id: string; body: Body }>({
      query: ({ id, body }) => ({
        url: `/admin/content/${id}`,
        method: "PATCH",
        body,
      }),
      transformResponse: cast<ContentFull>(),
      invalidatesTags: ["Content"],
    }),
    publishContent: b.mutation<
      ContentFull,
      { id: string; publishAt?: string }
    >({
      query: ({ id, publishAt }) => ({
        url: `/admin/content/${id}/publish`,
        method: "POST",
        body: publishAt ? { publishAt } : {},
      }),
      transformResponse: cast<ContentFull>(),
      invalidatesTags: ["Content"],
    }),
    unpublishContent: b.mutation<ContentFull, string>({
      query: (id) => ({ url: `/admin/content/${id}/unpublish`, method: "POST" }),
      transformResponse: cast<ContentFull>(),
      invalidatesTags: ["Content"],
    }),
    deleteContent: b.mutation<{ id: string }, string>({
      query: (id) => ({ url: `/admin/content/${id}`, method: "DELETE" }),
      transformResponse: cast<{ id: string }>(),
      invalidatesTags: ["Content"],
    }),

    banners: b.query<Banner[], void>({
      query: () => "/admin/banners",
      transformResponse: cast<Banner[]>(),
      providesTags: ["Banners"],
    }),
    saveBanner: b.mutation<Banner, { id?: string; body: Body }>({
      query: ({ id, body }) => ({
        url: id ? `/admin/banners/${id}` : "/admin/banners",
        method: id ? "PATCH" : "POST",
        body,
      }),
      transformResponse: cast<Banner>(),
      invalidatesTags: ["Banners"],
    }),
    deleteBanner: b.mutation<{ id: string }, string>({
      query: (id) => ({ url: `/admin/banners/${id}`, method: "DELETE" }),
      transformResponse: cast<{ id: string }>(),
      invalidatesTags: ["Banners"],
    }),

    homeSections: b.query<HomeSection[], void>({
      query: () => "/admin/home-sections",
      transformResponse: cast<HomeSection[]>(),
      providesTags: ["HomeSections"],
    }),
    saveHomeSections: b.mutation<
      HomeSection[],
      { key: string; isActive: boolean }[]
    >({
      query: (sections) => ({
        url: "/admin/home-sections",
        method: "PUT",
        body: { sections },
      }),
      transformResponse: cast<HomeSection[]>(),
      invalidatesTags: ["HomeSections"],
    }),

    menu: b.query<MenuItem[], MenuName>({
      query: (menu) => `/admin/menus/${menu}`,
      transformResponse: cast<MenuItem[]>(),
      providesTags: (_r, _e, menu) => [{ type: "Menus", id: menu }],
    }),
    saveMenu: b.mutation<MenuItem[], { menu: MenuName; items: MenuItem[] }>({
      query: ({ menu, items }) => ({
        url: `/admin/menus/${menu}`,
        method: "PUT",
        body: { items },
      }),
      transformResponse: cast<MenuItem[]>(),
      invalidatesTags: (_r, _e, { menu }) => [{ type: "Menus", id: menu }],
    }),

    redirects: b.query<Redirect[], void>({
      query: () => "/admin/redirects",
      transformResponse: cast<Redirect[]>(),
      providesTags: ["Redirects"],
    }),
    createRedirect: b.mutation<Redirect, Body>({
      query: (body) => ({ url: "/admin/redirects", method: "POST", body }),
      transformResponse: cast<Redirect>(),
      invalidatesTags: ["Redirects"],
    }),
    deleteRedirect: b.mutation<{ id: string }, string>({
      query: (id) => ({ url: `/admin/redirects/${id}`, method: "DELETE" }),
      transformResponse: cast<{ id: string }>(),
      invalidatesTags: ["Redirects"],
    }),
  }),
});

export const {
  useContentListQuery,
  useContentOneQuery,
  useCreateContentMutation,
  useUpdateContentMutation,
  usePublishContentMutation,
  useUnpublishContentMutation,
  useDeleteContentMutation,
  useBannersQuery,
  useSaveBannerMutation,
  useDeleteBannerMutation,
  useHomeSectionsQuery,
  useSaveHomeSectionsMutation,
  useMenuQuery,
  useSaveMenuMutation,
  useRedirectsQuery,
  useCreateRedirectMutation,
  useDeleteRedirectMutation,
} = contentApi;
