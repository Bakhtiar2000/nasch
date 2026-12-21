import type { NextConfig } from "next";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:5000";

const isDev = process.env.NODE_ENV === "development";

// Static CSP � the D-12 outcome. A per-request nonce cannot coexist with the
// prerendered shell (Next: "PPR is incompatible with nonce-based CSP"), and an
// SRI-only policy blocks the inline bootstrap scripts. So scripts allow
// 'unsafe-inline' and the rest of the policy does the containment: no third-party
// origins, no plugins, no <base> hijack, no framing, same-origin forms/fetch.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' blob: data: ${process.env.NEXT_PUBLIC_MEDIA_ORIGIN ?? ""}`.trim(),
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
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
