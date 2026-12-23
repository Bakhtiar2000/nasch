import { NextResponse, type NextRequest } from "next/server";

/**
 * One job: locale routing (`/` = Bengali, `/en` = English). The CSP is static
 * and set in `next.config.ts` (D-12: a nonce cannot coexist with the
 * prerendered shell). Authentication is NOT
 * decided here (the access token lives in memory; the server cannot see it) —
 * pages and the backend enforce it.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Canonical Bengali URLs carry no prefix.
  if (pathname === "/bn" || pathname.startsWith("/bn/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }

  const isEnglish = pathname === "/en" || pathname.startsWith("/en/");
  if (isEnglish) return NextResponse.next();
  return NextResponse.rewrite(
    new URL(`/bn${pathname === "/" ? "" : pathname}${search}`, request.url),
  );
}

export const config = {
  matcher: [
    {
      // Not the API proxy (/backend/*), the cache-refresh hook (/api/*),
      // framework assets, the shared-link image (app root, one URL for both
      // languages) or files with an extension. Both slugs are reserved by
      // the CMS, so no page is lost.
      source:
        "/((?!(?:backend|api)(?:/|$)|_next/static|_next/image|opengraph-image|.*\\..*).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
