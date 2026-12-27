import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { get } from "../catalogue/server";
import type { PublicPopup } from "../popup";
import { DEFAULT_SECTIONS } from "./home";
import type {
  ContentCard,
  HomeContent,
  Menus,
  PageBannerKey,
  PublicBanner,
  PublicContent,
} from "./types";

// Public content reads, cached for minutes like the catalogue: a scheduled
// page goes live within minutes of its time.

/** The standard homepage, used when the API cannot answer. */
export const DEFAULT_HOME: HomeContent = {
  sections: DEFAULT_SECTIONS,
  heroes: [],
  hero: null,
  promos: [],
  posts: [],
};

export async function getHome(): Promise<HomeContent> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  const home = (await get<HomeContent>("/content/home"))?.data;
  // An API from before D-81 answers with bare section names: use the standard page.
  if (!home || !home.sections.every((s) => typeof s === "object"))
    return DEFAULT_HOME;
  return { ...home, heroes: home.heroes ?? (home.hero ? [home.hero] : []) };
}

/** The live staff banner for each page that has one (D-74). */
export async function getPageBanners(): Promise<
  Partial<Record<PageBannerKey, PublicBanner>>
> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (
      await get<Partial<Record<PageBannerKey, PublicBanner>>>(
        "/content/page-banners",
      )
    )?.data ?? {}
  );
}

/** The welcome pop-up that is live now (D-75), if any. */
export async function getPopup(): Promise<PublicPopup | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (await get<PublicPopup | null>("/content/popup"))?.data ?? null;
}

export async function getFooterPages(): Promise<
  { slug: string; title: string }[]
> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (await get<{ slug: string; title: string }[]>("/content/footer"))?.data ??
    []
  );
}

/** The header and footer links staff set (D-58); none when the API is away. */
export async function getMenus(): Promise<Menus> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (await get<Menus>("/content/menus"))?.data ?? {
      header: [],
      footer: [],
    }
  );
}

export async function getPage(slug: string): Promise<PublicContent | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (await get<PublicContent>(`/content/pages/${encodeURIComponent(slug)}`))
      ?.data ?? null
  );
}

export async function getPost(slug: string): Promise<PublicContent | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (await get<PublicContent>(`/content/posts/${encodeURIComponent(slug)}`))
      ?.data ?? null
  );
}

export async function getPosts(page: number) {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  const r = await get<ContentCard[]>(`/content/posts?pageNumber=${page}`);
  return r ? { posts: r.data, totalPages: r.meta?.totalPages ?? 1 } : null;
}

/** Where an old address moved, if it did. */
export async function getRedirect(
  path: string,
): Promise<{ toPath: string; permanent: boolean } | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (
      await get<{ toPath: string; permanent: boolean }>(
        `/content/redirect?path=${encodeURIComponent(path)}`,
      )
    )?.data ?? null
  );
}

export async function getContentSitemap(): Promise<
  { path: string; updatedAt: string }[]
> {
  "use cache";
  cacheLife("hours");
  cacheTag("content");
  return (
    (await get<{ path: string; updatedAt: string }[]>("/content/sitemap"))
      ?.data ?? []
  );
}
