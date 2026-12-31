import { connection } from "next/server";
import { getDeliverySummary, getProductFeed } from "@/lib/catalogue/server";
import { merchantFeedXml } from "@/lib/feeds/merchant";
import { getStoreContact } from "@/lib/settings/server";
import { siteConfig } from "@/site.config";

/**
 * The shopping feed for Google Merchant Center and the Meta catalogue
 * (`/feeds/products.xml`). Built per request, never at build time when the
 * API may not be up; the data behind it is cached and dropped on any
 * catalogue change. Register this address as a scheduled fetch in each
 * vendor's console (docs/RUNBOOK.md).
 */
export async function GET() {
  await connection();
  const [feed, delivery, store] = await Promise.all([
    getProductFeed().catch(() => null),
    getDeliverySummary(),
    getStoreContact(),
  ]);
  if (!feed)
    return new Response("Product feed is unavailable, try again shortly.", {
      status: 503,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "retry-after": "300",
      },
    });
  const brand = store.name?.trim() || siteConfig.brand.name;
  const xml = merchantFeedXml(feed, {
    brand: siteConfig.brand.name,
    title: brand,
    description: `${brand}: chocolates, pralines, cakes and gift boxes.`,
    delivery,
  });
  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      // Vendors fetch it at most a few times a day; shops' CDNs may keep it briefly.
      "cache-control": "public, max-age=300",
    },
  });
}
