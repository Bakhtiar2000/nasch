import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { get } from "../catalogue/server";
import type { Locale } from "../i18n";
import type {
  ContentCard,
  HomeContent,
  Menus,
  PublicContent,
} from "./types";

// Public content reads, cached for minutes like the catalogue: a scheduled
// page goes live within minutes of its time.

/** The homepage before M-45, used when the API cannot answer. */
export const DEFAULT_HOME: HomeContent = {
  sections: ["hero", "categories", "featured", "collections", "newsletter"],
  hero: null,
  promos: [],
  posts: [],
};

export async function getHome(locale: Locale): Promise<HomeContent> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (await get<HomeContent>("/content/home", locale))?.data ?? DEFAULT_HOME;
}

export async function getFooterPages(
  locale: Locale,
): Promise<{ slug: string; title: string }[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (await get<{ slug: string; title: string }[]>("/content/footer", locale))
      ?.data ?? []
  );
}

/** The header and footer links staff set (D-58); none when the API is away. */
export async function getMenus(locale: Locale): Promise<Menus> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (await get<Menus>("/content/menus", locale))?.data ?? {
      header: [],
      footer: [],
    }
  );
}

export async function getPage(
  slug: string,
  locale: Locale,
): Promise<PublicContent | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (await get<PublicContent>(`/content/pages/${encodeURIComponent(slug)}`, locale))
      ?.data ?? null
  );
}

export async function getPost(
  slug: string,
  locale: Locale,
): Promise<PublicContent | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return (
    (await get<PublicContent>(`/content/posts/${encodeURIComponent(slug)}`, locale))
      ?.data ?? null
  );
}

export async function getPosts(locale: Locale, page: number) {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  const r = await get<ContentCard[]>(`/content/posts?pageNumber=${page}`, locale);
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
        "bn",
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
    (await get<{ path: string; updatedAt: string }[]>("/content/sitemap", "bn"))
      ?.data ?? []
  );
}
