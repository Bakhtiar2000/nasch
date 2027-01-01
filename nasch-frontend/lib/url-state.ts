/**
 * A list's filters, sort and page as query parameters (D-109), so a filtered
 * view can be refreshed, bookmarked, shared and linked to from the console
 * home. Every value is a string; a value equal to its default is left out of
 * the address, so an unfiltered list keeps a clean one.
 */

export type UrlState = Record<string, string>;

/** The known keys from the query, defaults for the rest. Unknown keys are ignored. */
export function readUrlState<T extends UrlState>(
  search: URLSearchParams,
  defaults: T,
): T {
  const out = { ...defaults };
  for (const k of Object.keys(defaults) as (keyof T & string)[]) {
    const v = search.get(k);
    if (v !== null) out[k] = v as T[typeof k];
  }
  return out;
}

/**
 * The address for `state`: its keys set (or dropped when at their default),
 * other parameters and the hash kept as they were.
 */
export function urlStateHref<T extends UrlState>(
  url: { pathname: string; search: string; hash: string },
  state: T,
  defaults: T,
): string {
  const q = new URLSearchParams(url.search);
  for (const k of Object.keys(defaults)) {
    const v = state[k];
    if (v === undefined || v === defaults[k]) q.delete(k);
    else q.set(k, v);
  }
  const s = q.toString();
  return `${url.pathname}${s ? `?${s}` : ""}${url.hash}`;
}
