import type { NextConfig } from "next";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:5000";

const isDev = process.env.NODE_ENV === "development";

// Where uploaded photos live: the API's S3_PUBLIC_URL (a CDN in production,
// MinIO locally). Read at build and at start. Photos are resized and re-encoded
// by the Next image optimizer (served from this origin as /_next/image), so a
// phone downloads a photo the size of its slot, not the 1600 px upload (D-63).
// Unset, no remote photo can be shown: the optimizer refuses unknown hosts.
function mediaBase(raw: string | undefined): URL | null {
  if (!raw?.trim()) return null;
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}
const media = mediaBase(process.env.MEDIA_ORIGIN);
if (!media && process.env.NODE_ENV === "production")
  console.warn(
    "MEDIA_ORIGIN is not set: product and banner photos will not be shown (see docs/DEPLOYMENT.md).",
  );
// Next refuses to fetch from private addresses unless told; only a local media
// server (MinIO in development and the browser suites) may be one.
const mediaIsLocal =
  !!media && ["localhost", "127.0.0.1", "[::1]"].includes(media.hostname);

// Static CSP - the D-12 outcome. A per-request nonce cannot coexist with the
// prerendered shell (Next: "PPR is incompatible with nonce-based CSP"), and an
// SRI-only policy blocks the inline bootstrap scripts. So scripts allow
// 'unsafe-inline' and the rest of the policy does the containment: no third-party
// origins (except consented tags, below), no plugins, no <base> hijack, no framing, same-origin forms/fetch.
//
// Third-party tags (M-44) widen it only for the vendors whose id is set at
// build time, and their scripts load only after consent (lib/analytics/vendors.ts).
// Tags added inside a GTM container need their own origins here.
const google =
  /^G-[A-Z0-9]{4,16}$/.test(process.env.NEXT_PUBLIC_GA_ID ?? "") ||
  /^GTM-[A-Z0-9]{4,12}$/.test(process.env.NEXT_PUBLIC_GTM_ID ?? "");
const meta = /^\d{6,20}$/.test(process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "");
// Microsoft Clarity (D-114): Microsoft's documented hosts. It load-balances
// across lettered subdomains, hence the wildcard.
const clarity = /^[a-z0-9]{6,20}$/.test(
  process.env.NEXT_PUBLIC_CLARITY_ID?.trim() ?? "",
);
const CLARITY = ["https://*.clarity.ms", "https://c.bing.com"];
const vendors = {
  script: [
    ...(google ? ["https://www.googletagmanager.com"] : []),
    ...(meta ? ["https://connect.facebook.net"] : []),
    ...(clarity ? CLARITY : []),
  ],
  connect: [
    ...(google
      ? [
          "https://www.googletagmanager.com",
          "https://*.google-analytics.com",
          "https://*.analytics.google.com",
        ]
      : []),
    ...(meta
      ? ["https://www.facebook.com", "https://connect.facebook.net"]
      : []),
    ...(clarity ? CLARITY : []),
  ],
  img: [
    ...(google
      ? ["https://www.googletagmanager.com", "https://*.google-analytics.com"]
      : []),
    ...(meta ? ["https://www.facebook.com"] : []),
    ...(clarity ? CLARITY : []),
  ],
};
const extra = (list: string[]) => (list.length ? ` ${list.join(" ")}` : "");
// Cloudflare Turnstile (M-60, D-93): the owner switches it on at run time in
// Settings → Integrations, so its origin is always allowed; the script itself
// loads only on a form page while the check is on.
const TURNSTILE = "https://challenges.cloudflare.com";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${TURNSTILE}${extra(vendors.script)}`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' blob: data: ${media?.origin ?? ""}${extra(vendors.img)}`
    .replace(/\s+/g, " ")
    .trim(),
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}${extra(vendors.connect)}`,
  `frame-src ${TURNSTILE}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    remotePatterns: media
      ? [new URL(`${media.href.replace(/\/+$/, "")}/**`)]
      : [],
    dangerouslyAllowLocalIP: mediaIsLocal,
    // Upload keys are random and never reused (storage.service), so a resized
    // copy can be kept for a month.
    minimumCacheTTL: 31 * 24 * 60 * 60,
  },
  async redirects() {
    // The site ran in Bengali and English until D-72; links shared or indexed
    // then (`/en/…`, `/bn/…`) land on the same page, permanently.
    return ["en", "bn"].flatMap((l) => [
      { source: `/${l}`, destination: "/", permanent: true },
      { source: `/${l}/:path*`, destination: "/:path*", permanent: true },
    ]);
  },
  async rewrites() {
    // The browser only ever talks to its own origin: the refresh cookie stays
    // first-party (SameSite=Lax) and there is no CORS surface to defend.
    return [
      { source: "/backend/:path*", destination: `${API_ORIGIN}/api/v1/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
