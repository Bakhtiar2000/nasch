import type { MetadataRoute } from "next";
import { absolute } from "@/lib/seo";

/** Keep private and transactional pages out of search; the shop itself is open. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/cart",
        "/checkout",
        "/order/",
        "/account",
        "/track",
        "/newsletter/",
        "/backend/",
        "/search",
      ],
    },
    sitemap: absolute("/sitemap.xml"),
  };
}
