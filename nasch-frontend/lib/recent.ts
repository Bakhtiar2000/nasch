/** Recently viewed products live only in this browser: no account, no tracking. */
export const RECENT_KEY = "nasch.recent";
export const RECENT_MAX = 12;
const SLUG = /^[a-z0-9-]{1,120}$/;

/** The stored list, ignoring anything that is not a list of slugs. */
export function parseRecent(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v)
      ? v
          .filter((s): s is string => typeof s === "string" && SLUG.test(s))
          .slice(0, RECENT_MAX)
      : [];
  } catch {
    return [];
  }
}

/** Put `slug` first, without repeats, keeping at most RECENT_MAX. */
export function remember(list: string[], slug: string): string[] {
  if (!SLUG.test(slug)) return list;
  return [slug, ...list.filter((s) => s !== slug)].slice(0, RECENT_MAX);
}
