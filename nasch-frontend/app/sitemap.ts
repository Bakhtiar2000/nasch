import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSitemapFeed } from "@/lib/catalogue/server";
import { getContentSitemap } from "@/lib/content/server";
import { absolute, absoluteUrl } from "@/lib/seo";
import { siteConfig } from "@/site.config";

type Entry = MetadataRoute.Sitemap[number];

/** One entry per page. */
const entry = (
  path: string,
  lastModified?: string,
  priority?: number,
  images?: string[],
): Entry => ({
  url: absolute(path),
  ...(lastModified ? { lastModified } : {}),
  ...(priority ? { priority } : {}),
  // Image sitemap: product photos found through their page.
  ...(images?.length ? { images: images.map(absoluteUrl) } : {}),
});

/**
 * Published products, active categories (while they are switched on in
 * site.config.ts) and live collections. Built per
 * request (never at build time, when the API may not be up) from a feed the
 * catalogue cache keeps for an hour.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const [feed, content] = await Promise.all([
    getSitemapFeed().catch(() => null),
    getContentSitemap().catch(() => []),
  ]);
  const fixed = [
    entry("/", undefined, 1),
    entry("/shop", undefined, 0.9),
    entry("/collections", undefined, 0.6),
    entry("/custom-orders", undefined, 0.5),
    entry("/blog", undefined, 0.5),
    // Only live pages and posts; drafts and scheduled ones are not listed.
    ...content.map((c) => entry(c.path, c.updatedAt, 0.5)),
  ];
  if (!feed) return fixed;
  return [
    ...fixed,
    ...(siteConfig.catalogue.categories ? feed.categories : []).map((c) =>
      entry(`/category/${c.slug}`, c.updatedAt, 0.8),
    ),
    ...feed.collections.map((c) =>
      entry(`/collection/${c.slug}`, c.updatedAt, 0.6),
    ),
    ...feed.products.map((p) =>
      entry(`/product/${p.slug}`, p.updatedAt, 0.7, p.images),
    ),
  ];
}
