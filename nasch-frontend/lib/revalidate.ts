import { createHash, timingSafeEqual } from "node:crypto";

/**
 * On-demand cache refresh (D-55). The API calls `POST /api/revalidate` after a
 * console change with the cache tags it made stale; the storefront's cached
 * reads (`cacheTag(...)` in lib/{catalogue,content,settings}/server.ts) are
 * dropped so the next visitor sees the change, instead of after cacheLife.
 */
export const CACHE_TAGS = [
  "catalogue",
  "content",
  "reviews",
  "settings",
] as const;
export type CacheTag = (typeof CACHE_TAGS)[number];

const digest = (s: string) => createHash("sha256").update(s).digest();

/** `Authorization: Bearer <secret>`, compared in constant time. */
export function authorised(
  header: string | null,
  secret: string | undefined,
): boolean {
  if (!secret || secret.length < 32 || !header?.startsWith("Bearer "))
    return false;
  return timingSafeEqual(digest(header.slice(7)), digest(secret));
}

/** The tags of a request body, or null if it names anything else. */
export function tagsOf(body: unknown): CacheTag[] | null {
  const tags = (body as { tags?: unknown } | null)?.tags;
  if (
    !Array.isArray(tags) ||
    tags.length === 0 ||
    tags.length > CACHE_TAGS.length * 2
  )
    return null;
  if (!tags.every((t) => (CACHE_TAGS as readonly unknown[]).includes(t)))
    return null;
  return [...new Set(tags as CacheTag[])];
}
