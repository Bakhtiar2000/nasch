/**
 * The open tab of a tab set, and where the arrow keys move to (WAI-ARIA tabs
 * pattern). Pure, so the component stays a thin shell over it.
 */

/** The tab asked for, if there is one by that id; otherwise the first. */
export function pickTab(
  ids: readonly string[],
  wanted: string | null | undefined,
): string | undefined {
  return wanted && ids.includes(wanted) ? wanted : ids[0];
}

/** The tab a key moves to from `current`, or null for a key tabs ignore. */
export function stepTab(
  ids: readonly string[],
  current: string,
  key: string,
): string | null {
  const at = ids.indexOf(current);
  if (at < 0 || ids.length === 0) return null;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return ids[(at + 1) % ids.length];
    case "ArrowLeft":
    case "ArrowUp":
      return ids[(at - 1 + ids.length) % ids.length];
    case "Home":
      return ids[0];
    case "End":
      return ids[ids.length - 1];
    default:
      return null;
  }
}

/** The address with `param` set to `id` (dropped for the first tab), the rest kept. */
export function tabHref(
  url: { pathname: string; search: string; hash: string },
  param: string,
  id: string,
  first: string | undefined,
): string {
  const q = new URLSearchParams(url.search);
  if (id === first) q.delete(param);
  else q.set(param, id);
  const s = q.toString();
  return `${url.pathname}${s ? `?${s}` : ""}${url.hash}`;
}
