import type { FeedProduct, ProductFeed } from "@/lib/catalogue/server";
import { absolute, absoluteUrl, type DeliverySummary } from "@/lib/seo";

/**
 * The shopping feed: RSS 2.0 with Google's product namespace, the format both
 * Google Merchant Center and the Meta (Facebook/Instagram) catalogue read.
 * One item per live variant; variants of a product share `item_group_id`.
 * Prices are exactly what the product page shows (the API prices with
 * `PricingService`); while on sale, `price` is the struck-through price and
 * `sale_price` what the shopper pays, as both vendors require.
 */

export interface FeedOptions {
  brand: string;
  title: string;
  description: string;
  delivery: DeliverySummary | null;
}

/** Limits from the Google product data specification. */
const MAX_TITLE = 150;
const MAX_DESCRIPTION = 5000;
const MAX_EXTRA_IMAGES = 10;

/** XML-safe text: control characters dropped, markup characters escaped. */
export function xmlText(v: string): string {
  return v
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const clip = (v: string, max: number) =>
  v.length <= max ? v : `${v.slice(0, max - 1).trimEnd()}…`;

const tag = (name: string, value: string | number | null | undefined) =>
  value === null || value === undefined || value === ""
    ? ""
    : `<g:${name}>${xmlText(String(value))}</g:${name}>`;

const bdt = (amount: string) => `${amount} BDT`;

/** The variant's own photo first, then the product's, without repeats. */
function imagesFor(p: FeedProduct, variantId: string): string[] {
  const own = p.images.filter((i) => i.variantId === variantId);
  const shared = p.images.filter((i) => i.variantId === null);
  const rest = p.images.filter(
    (i) => i.variantId !== null && i.variantId !== variantId,
  );
  return [
    ...new Set([...own, ...shared, ...rest].map((i) => absoluteUrl(i.url))),
  ];
}

export function feedItems(
  p: FeedProduct,
  generatedAt: string,
  opts: FeedOptions,
): string[] {
  const link = absolute(`/product/${p.slug}`);
  const grouped = p.variants.length > 1;
  return p.variants.flatMap((v) => {
    const images = imagesFor(p, v.id);
    // Both vendors refuse an item without a picture; it would only be rejected.
    if (!images.length) return [];
    const title = clip(
      grouped && v.label ? `${p.name} – ${v.label}` : p.name,
      MAX_TITLE,
    );
    const description = clip(
      (p.description ?? "").trim() || p.name,
      MAX_DESCRIPTION,
    );
    const sale = v.onSale && v.compareAtPrice !== null;
    const fields = [
      tag("id", v.sku),
      grouped ? tag("item_group_id", p.id) : "",
      tag("title", title),
      tag("description", description),
      tag("link", link),
      tag("image_link", images[0]),
      ...images
        .slice(1, 1 + MAX_EXTRA_IMAGES)
        .map((u) => tag("additional_image_link", u)),
      tag("availability", v.inStock ? "in_stock" : "out_of_stock"),
      tag("price", bdt(sale ? v.compareAtPrice! : v.price)),
      sale ? tag("sale_price", bdt(v.price)) : "",
      sale && v.saleEndsAt
        ? tag("sale_price_effective_date", `${generatedAt}/${v.saleEndsAt}`)
        : "",
      tag("brand", opts.brand),
      tag("condition", "new"),
      // Own-brand confectionery has no GTIN or manufacturer part number.
      tag("identifier_exists", "no"),
      tag("product_type", p.category),
      grouped ? tag("size", v.label) : "",
      v.weightGrams > 0 ? tag("shipping_weight", `${v.weightGrams} g`) : "",
      opts.delivery?.standardFee
        ? `<g:shipping>${tag("country", "BD")}${tag("price", bdt(opts.delivery.standardFee))}</g:shipping>`
        : "",
    ].filter(Boolean);
    return [`<item>${fields.join("")}</item>`];
  });
}

export function merchantFeedXml(feed: ProductFeed, opts: FeedOptions): string {
  const items = feed.products.flatMap((p) =>
    feedItems(p, feed.generatedAt, opts),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "<channel>",
    `<title>${xmlText(opts.title)}</title>`,
    `<link>${xmlText(absolute("/"))}</link>`,
    `<description>${xmlText(opts.description)}</description>`,
    ...items,
    "</channel>",
    "</rss>",
    "",
  ].join("\n");
}
