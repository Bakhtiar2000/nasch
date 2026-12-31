import { describe, expect, it } from "vitest";
import type { FeedProduct } from "@/lib/catalogue/server";
import { feedItems, merchantFeedXml, xmlText } from "./merchant";

const opts = {
  brand: "Nasch Chocolate",
  title: "Nasch Chocolate",
  description: "Chocolates & cakes",
  delivery: {
    standardFee: "120.00",
    freeOverSubtotal: null,
    minFee: "60.00",
    maxFee: "120.00",
  },
};
const at = "2026-12-29T00:00:00.000Z";

const product = (over: Partial<FeedProduct> = {}): FeedProduct => ({
  id: "p1",
  slug: "velvet-dark",
  name: "Velvet Dark",
  description: "Smooth 70% dark",
  category: "Chocolates",
  fulfilmentMode: "STOCKED",
  shelfLifeDays: 180,
  leadTimeHours: 0,
  updatedAt: at,
  images: [
    { url: "/media/shared.png", variantId: null },
    { url: "https://cdn.example/big.webp", variantId: "v2" },
  ],
  variants: [
    {
      id: "v1",
      sku: "VD-80",
      label: "80 g",
      price: "450.00",
      compareAtPrice: null,
      onSale: false,
      saleEndsAt: null,
      inStock: true,
      weightGrams: 80,
    },
    {
      id: "v2",
      sku: "VD-200",
      label: "200 g",
      price: "800.00",
      compareAtPrice: "1100.00",
      onSale: true,
      saleEndsAt: "2027-01-05T18:00:00.000Z",
      inStock: false,
      weightGrams: 200,
    },
  ],
  ...over,
});

const field = (item: string, name: string) =>
  [...item.matchAll(new RegExp(`<g:${name}>([^<]*)</g:${name}>`, "g"))].map(
    (m) => m[1],
  );

describe("xmlText", () => {
  it("escapes markup and drops control characters", () => {
    expect(xmlText(`Tom & Jerry's <b>"box"</b>\u0007`)).toBe(
      "Tom &amp; Jerry&apos;s &lt;b&gt;&quot;box&quot;&lt;/b&gt;",
    );
  });
});

describe("feedItems", () => {
  it("lists each variant, grouped, at the page price", () => {
    const [a, b] = feedItems(product(), at, opts);
    expect(field(a, "id")).toEqual(["VD-80"]);
    expect(field(a, "item_group_id")).toEqual(["p1"]);
    expect(field(a, "title")).toEqual(["Velvet Dark – 80 g"]);
    expect(field(a, "size")).toEqual(["80 g"]);
    expect(field(a, "price")).toEqual(["450.00 BDT", "120.00 BDT"]); // item + shipping
    expect(field(a, "sale_price")).toEqual([]);
    expect(field(a, "availability")).toEqual(["in_stock"]);
    expect(field(a, "link")).toEqual([
      "http://localhost:3000/product/velvet-dark",
    ]);
    expect(field(a, "image_link")).toEqual([
      "http://localhost:3000/media/shared.png",
    ]);
    expect(field(a, "brand")).toEqual(["Nasch Chocolate"]);
    expect(field(a, "condition")).toEqual(["new"]);
    expect(field(a, "identifier_exists")).toEqual(["no"]);
    expect(field(a, "shipping_weight")).toEqual(["80 g"]);
    expect(a).toContain(
      "<g:shipping><g:country>BD</g:country><g:price>120.00 BDT</g:price></g:shipping>",
    );

    // On sale: price is the struck-through one, sale_price what is paid.
    expect(field(b, "price")[0]).toBe("1100.00 BDT");
    expect(field(b, "sale_price")).toEqual(["800.00 BDT"]);
    expect(field(b, "sale_price_effective_date")).toEqual([
      `${at}/2027-01-05T18:00:00.000Z`,
    ]);
    expect(field(b, "availability")).toEqual(["out_of_stock"]);
    // Its own photo leads, the shared one follows.
    expect(field(b, "image_link")).toEqual(["https://cdn.example/big.webp"]);
    expect(field(b, "additional_image_link")).toEqual([
      "http://localhost:3000/media/shared.png",
    ]);
  });

  it("does not group a single variant and states no delivery when none is set", () => {
    const [only] = feedItems(
      product({ variants: [product().variants[0]] }),
      at,
      { ...opts, delivery: null },
    );
    expect(field(only, "item_group_id")).toEqual([]);
    expect(field(only, "size")).toEqual([]);
    expect(field(only, "title")).toEqual(["Velvet Dark"]);
    expect(only).not.toContain("<g:shipping>");
  });

  it("leaves out items without a picture, which vendors would reject", () => {
    expect(feedItems(product({ images: [] }), at, opts)).toEqual([]);
  });

  it("falls back to the name for a missing description and clips long titles", () => {
    const [item] = feedItems(
      product({
        name: "N".repeat(200),
        description: "  ",
        variants: [product().variants[0]],
      }),
      at,
      opts,
    );
    expect(field(item, "title")[0]).toHaveLength(150);
    expect(field(item, "description")[0]).toBe("N".repeat(200));
  });
});

describe("merchantFeedXml", () => {
  it("is an RSS 2.0 document in Google's namespace", () => {
    const xml = merchantFeedXml(
      { generatedAt: at, products: [product()] },
      opts,
    );
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain(
      '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    );
    expect(xml).toContain("<description>Chocolates &amp; cakes</description>");
    expect(xml.match(/<item>/g)).toHaveLength(2);
  });
});
