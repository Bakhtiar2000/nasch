import type { NextConfig } from "next";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:5000";

const isDev = process.env.NODE_ENV === "development";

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
const vendors = {
  script: [
    ...(google ? ["https://www.googletagmanager.com"] : []),
    ...(meta ? ["https://connect.facebook.net"] : []),
  ],
  connect: [
    ...(google
      ? [
          "https://www.googletagmanager.com",
          "https://*.google-analytics.com",
          "https://*.analytics.google.com",
        ]
      : []),
    ...(meta ? ["https://www.facebook.com", "https://connect.facebook.net"] : []),
  ],
  img: [
    ...(google
      ? ["https://www.googletagmanager.com", "https://*.google-analytics.com"]
      : []),
    ...(meta ? ["https://www.facebook.com"] : []),
  ],
};
const extra = (list: string[]) => (list.length ? ` ${list.join(" ")}` : "");

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${extra(vendors.script)}`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' blob: data: ${process.env.NEXT_PUBLIC_MEDIA_ORIGIN ?? ""}${extra(vendors.img)}`
    .replace(/\s+/g, " ")
    .trim(),
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}${extra(vendors.connect)}`,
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
