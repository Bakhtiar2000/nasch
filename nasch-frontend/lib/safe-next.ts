/** Only same-site paths — never `//evil.com`, `/\evil.com` or an absolute URL. */
export function safeNext(
  next: string | null | undefined,
  fallback = "/",
): string {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\")
  )
    return fallback;
  return next;
}
