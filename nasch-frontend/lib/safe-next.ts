const BASE = "http://same-site.invalid";

/**
 * Only same-site paths — never `//evil.com`, `/\evil.com`, an absolute URL,
 * or one a browser would turn into those: the URL parser drops tabs and line
 * breaks, so "/\t/evil.com" is "//evil.com" by the time it navigates. The
 * path is parsed the way the browser will parse it, and kept only if it
 * stays on this origin; what comes back is that parsed path.
 */
export function safeNext(
  next: string | null | undefined,
  fallback = "/",
): string {
  if (!next || !next.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(next))
    return fallback;
  try {
    const u = new URL(next, BASE);
    if (u.origin !== BASE || u.pathname.startsWith("//")) return fallback;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return fallback;
  }
}
