import { describe, expect, it } from "vitest";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  canonical,
  isPerishable,
  jsonLdScript,
  ogImages,
  organizationJsonLd,
  productJsonLd,
  websiteJsonLd,
  type ProductForJsonLd,
} from "./seo";
import { siteConfig } from "@/site.config";

describe("canonical", () => {
  it("is the bare path, one language, no alternates", () => {
    expect(canonical("/product/truffle")).toEqual({
      canonical: "/product/truffle",
    });
  });
});

describe("breadcrumbJsonLd", () => {
  it("numbers items and makes URLs absolute", () => {
    const b = breadcrumbJsonLd([
      { name: "Shop", path: "/shop" },
      { name: "Chocolates", path: "/category/chocolates" },
    ]);
    expect(b.itemListElement[1]).toEqual({
      "@type": "ListItem",
      position: 2,
      name: "Chocolates",
      item: "http://localhost:3000/category/chocolates",
    });
  });
});

describe("jsonLdScript", () => {
  it("cannot close the script tag", () => {
    const out = jsonLdScript({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("organizationJsonLd", () => {
  it("uses only contact details the owner set", () => {
    expect(
      organizationJsonLd({ name: " ", supportPhone: "", supportEmail: null }),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: siteConfig.brand.name,
      url: "http://localhost:3000/",
    });
    const o = organizationJsonLd({
      name: "NASCH Dhaka",
      supportPhone: " +8801700000000 ",
      supportEmail: "",
    });
    expect(o.name).toBe("NASCH Dhaka");
    expect(o.contactPoint).toEqual({
      "@type": "ContactPoint",
      contactType: "customer service",
      areaServed: "BD",
      availableLanguage: ["en"],
      telephone: "+8801700000000",
    });
  });
});

describe("ogImages", () => {
  it("falls back to the default shared-link picture", () => {
    expect(ogImages("https://cdn.example/x.webp")).toEqual([
      "https://cdn.example/x.webp",
    ]);
    expect(ogImages(null)).toEqual([
      expect.objectContaining({
        url: "/opengraph-image",
        width: 1200,
        height: 630,
      }),
    ]);
  });
});

describe("organizationJsonLd sameAs", () => {
  it("lists social profiles only when there are some", () => {
    expect(organizationJsonLd({})).not.toHaveProperty("sameAs");
    expect(
      organizationJsonLd({}, ["https://instagram.com/nasch"]).sameAs,
    ).toEqual(["https://instagram.com/nasch"]);
  });
});

describe("websiteJsonLd", () => {
  it("names the site, falling back to the brand, with no search action", () => {
    expect(websiteJsonLd(" ")).toEqual({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: siteConfig.brand.name,
      url: "http://localhost:3000/",
    });
    expect(websiteJsonLd("NASCH").name).toBe("NASCH");
  });
});

describe("absoluteUrl", () => {
  it("keeps absolute media and completes site paths", () => {
    expect(absoluteUrl("https://cdn.example/a.webp")).toBe(
      "https://cdn.example/a.webp",
    );
    expect(absoluteUrl("/media/a.png")).toBe(
      "http://localhost:3000/media/a.png",
    );
  });
});

describe("isPerishable", () => {
  it("follows the returns rule (D-31)", () => {
    expect(
      isPerishable({ fulfilmentMode: "MADE_TO_ORDER", shelfLifeDays: null }),
    ).toBe(true);
    expect(isPerishable({ fulfilmentMode: "STOCKED", shelfLifeDays: 14 })).toBe(
      true,
    );
    expect(isPerishable({ fulfilmentMode: "STOCKED", shelfLifeDays: 15 })).toBe(
      false,
    );
    expect(
      isPerishable({ fulfilmentMode: "STOCKED", shelfLifeDays: null }),
    ).toBe(false);
  });
});

describe("productJsonLd", () => {
  const base: ProductForJsonLd = {
    slug: "velvet-dark",
    name: "Velvet Dark",
    shortDescription: "Smooth 70% dark",
    metaDescription: null,
    fulfilmentMode: "STOCKED",
    shelfLifeDays: 180,
    defaultVariantId: "v2",
    images: [{ url: "/media/a.png" }, { url: "https://cdn.example/b.webp" }],
    variants: [
      {
        id: "v1",
        sku: "VD-80",
        price: "450.00",
        compareAtPrice: null,
        onSale: false,
        saleEndsAt: null,
        inStock: true,
      },
      {
        id: "v2",
        sku: "VD-200",
        price: "800.00",
        compareAtPrice: "1100.00",
        onSale: true,
        saleEndsAt: "2027-01-05T18:00:00.000Z",
        inStock: false,
      },
    ],
    rating: { average: null, count: 0 },
  };

  it("describes each variant at the page price with brand, url and absolute images", () => {
    const j = productJsonLd(base);
    expect(j).toMatchObject({
      "@type": "Product",
      name: "Velvet Dark",
      description: "Smooth 70% dark",
      url: "http://localhost:3000/product/velvet-dark",
      sku: "VD-200",
      brand: { "@type": "Brand", name: siteConfig.brand.name },
      image: [
        "http://localhost:3000/media/a.png",
        "https://cdn.example/b.webp",
      ],
    });
    expect(j.offers[0]).toEqual({
      "@type": "Offer",
      url: "http://localhost:3000/product/velvet-dark",
      sku: "VD-80",
      price: "450.00",
      priceCurrency: "BDT",
      itemCondition: "https://schema.org/NewCondition",
      availability: "https://schema.org/InStock",
    });
  });

  it("shows the struck-through price and when the sale ends", () => {
    expect(productJsonLd(base).offers[1]).toMatchObject({
      price: "800.00",
      availability: "https://schema.org/OutOfStock",
      priceValidUntil: "2027-01-05",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        priceType: "https://schema.org/StrikethroughPrice",
        price: "1100.00",
        priceCurrency: "BDT",
      },
    });
  });

  it("marks made-to-order items as such", () => {
    const j = productJsonLd({ ...base, fulfilmentMode: "MADE_TO_ORDER" });
    expect(j.offers[0].availability).toBe("https://schema.org/MadeToOrder");
    expect(j.offers[1].availability).toBe("https://schema.org/OutOfStock");
  });

  it("states delivery and returns only when the shop has set them", () => {
    const none = productJsonLd(base, {
      delivery: {
        standardFee: null,
        freeOverSubtotal: null,
        minFee: "60.00",
        maxFee: "120.00",
      },
      returnsWindowDays: null,
    });
    expect(none.offers[0]).not.toHaveProperty("shippingDetails");
    expect(none.offers[0]).not.toHaveProperty("hasMerchantReturnPolicy");

    const set = productJsonLd(base, {
      delivery: {
        standardFee: "120.00",
        freeOverSubtotal: null,
        minFee: "60.00",
        maxFee: "120.00",
      },
      returnsWindowDays: 7,
    });
    expect(set.offers[0]).toMatchObject({
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: "120.00",
          currency: "BDT",
        },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "BD" },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "BD",
        returnPolicyCategory:
          "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 7,
      },
    });
  });

  it("tells search engines perishables cannot be returned for a change of mind", () => {
    for (const p of [
      { ...base, shelfLifeDays: 5 },
      { ...base, fulfilmentMode: "MADE_TO_ORDER" as const },
    ]) {
      expect(
        productJsonLd(p, { returnsWindowDays: 7 }).offers[0]
          .hasMerchantReturnPolicy,
      ).toEqual({
        "@type": "MerchantReturnPolicy",
        applicableCountry: "BD",
        returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
      });
    }
    expect(
      productJsonLd(base, { returnsWindowDays: 0 }).offers[0]
        .hasMerchantReturnPolicy?.returnPolicyCategory,
    ).toBe("https://schema.org/MerchantReturnNotPermitted");
  });

  it("adds ratings and up to five reviews only when approved reviews exist", () => {
    const review = {
      rating: 5,
      title: "Lovely",
      body: "Rich and smooth.",
      author: "Rina K.",
      createdAt: "2026-12-20T10:00:00.000Z",
    };
    const unrated = productJsonLd(base, { reviews: [review] });
    expect(unrated).not.toHaveProperty("aggregateRating");
    expect(unrated).not.toHaveProperty("review");

    const rated = productJsonLd(
      { ...base, rating: { average: "4.50", count: 8 } },
      { reviews: Array.from({ length: 8 }, () => review) },
    );
    expect(rated.aggregateRating).toMatchObject({
      ratingValue: "4.50",
      reviewCount: 8,
    });
    expect(rated.review).toHaveLength(5);
    expect(rated.review?.[0]).toEqual({
      "@type": "Review",
      author: { "@type": "Person", name: "Rina K." },
      datePublished: "2026-12-20",
      name: "Lovely",
      reviewBody: "Rich and smooth.",
      reviewRating: {
        "@type": "Rating",
        ratingValue: 5,
        bestRating: 5,
        worstRating: 1,
      },
    });
  });
});

describe("organizationJsonLd with a shop (D-87)", () => {
  const store = { name: "Nasch", supportPhone: "+8801711000000" };
  it("stays an Organization until a shop address is set", () => {
    const org = organizationJsonLd(store);
    expect(org["@type"]).toBe("Organization");
    expect(org).not.toHaveProperty("address");
  });

  it("becomes a Bakery with address, hours and map", () => {
    const b = organizationJsonLd(store, [], {
      streetAddress: "House 1, Road 2, Gulshan 2",
      city: "Dhaka",
      postalCode: "1212",
      hours: [
        { days: ["Fr"], from: "Fr", to: "Fr", opens: "15:00", closes: "21:00" },
      ],
      mapUrl: "https://maps.google.com/?cid=1",
    }) as Record<string, unknown>;
    expect(b["@type"]).toBe("Bakery");
    expect(b.address).toEqual({
      "@type": "PostalAddress",
      streetAddress: "House 1, Road 2, Gulshan 2",
      addressLocality: "Dhaka",
      postalCode: "1212",
      addressCountry: "BD",
    });
    expect(b.telephone).toBe("+8801711000000");
    expect(b.hasMap).toBe("https://maps.google.com/?cid=1");
    expect(b.openingHoursSpecification).toHaveLength(1);
    expect(String(b.image)).toMatch(/\/opengraph-image$/);
  });
});
