import type { MetadataRoute } from "next";

/** Keep private and transactional pages out of search; the shop itself is open. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/en/admin",
        "/cart",
        "/en/cart",
        "/checkout",
        "/en/checkout",
        "/order/",
        "/en/order/",
        "/account",
        "/en/account",
        "/track",
        "/en/track",
        "/backend/",
      ],
    },
  };
}
