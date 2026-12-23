import { describe, expect, it } from "vitest";
import {
  breadcrumbJsonLd,
  jsonLdScript,
  localeAlternates,
  ogImages,
  organizationJsonLd,
} from "./seo";

describe("localeAlternates", () => {
  it("gives both languages, x-default Bengali, canonical per language", () => {
    expect(localeAlternates("/product/truffle", "en")).toEqual({
      canonical: "/en/product/truffle",
      languages: {
        bn: "/product/truffle",
        en: "/en/product/truffle",
        "x-default": "/product/truffle",
      },
    });
    expect(localeAlternates("/", "bn").canonical).toBe("/");
    expect(localeAlternates("/", "en").languages.en).toBe("/en");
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
      name: "NASCH",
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
      availableLanguage: ["bn", "en"],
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
