/** An internal path ("/shop", "/blog/x?y=1") or an https address; null if fine. */
export function hrefProblem(href: string): string | null {
  if (href.length > 500) return 'A link is too long';
  if (/^\/(?![/\\])[^\s\\]*$/.test(href)) return null;
  try {
    const u = new URL(href);
    if (u.protocol === 'https:' && !u.username && !u.password) return null;
  } catch {
    /* fall through */
  }
  return 'A link must be a path on this site (starting with /) or an https:// address';
}
