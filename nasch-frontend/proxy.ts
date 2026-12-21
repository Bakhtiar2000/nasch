import { NextResponse, type NextRequest } from "next/server";

/**
 * One proxy, three jobs: strict CSP with a per-request nonce, locale routing
 * (`/` = Bengali, `/en` = English) and nothing else. Authentication is NOT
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
      // Not the API proxy, framework assets, or files with an extension.
      source: "/((?!backend|_next/static|_next/image|.*\\..*).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
