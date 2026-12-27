import { describe, expect, it } from "vitest";
import { DEFAULT_SECTIONS, linkOf, read, shelfQuery } from "./home";

describe("reading homepage settings (D-81)", () => {
  it("falls back to the standard on any wrong shape", () => {
    const r = read({
      title: "  ",
      eyebrow: 5,
      layout: "video",
      count: 99,
      fixed: "yes",
      items: [{ text: "a" }, "b", null],
    });
    expect(r.text("title")).toBeNull();
    expect(r.text("eyebrow")).toBeNull();
    expect(r.pick("layout", ["grid", "carousel"] as const, "grid")).toBe(
      "grid",
    );
    expect(r.num("count", 8, 2, 12)).toBe(12);
    expect(r.num("missing", 8, 2, 12)).toBe(8);
    expect(r.bool("fixed", false)).toBe(false);
    expect(r.list("items")).toEqual([{ text: "a" }]);
  });

  it("gives a link only with both halves", () => {
    expect(linkOf(read({ linkLabel: "Go", linkHref: "/shop" }))).toEqual({
      label: "Go",
      href: "/shop",
    });
    expect(linkOf(read({ linkLabel: "Go" }))).toBeNull();
    expect(
      linkOf(read({ link2Label: "More", link2Href: "/blog" }), "2"),
    ).toEqual({
      label: "More",
      href: "/blog",
    });
  });

  it("asks the catalogue for a shelf's products", () => {
    expect(shelfQuery(read({}))).toEqual({
      source: "featured",
      api: "featured=true&pageSize=8&sort=featured",
      href: "/shop",
    });
    expect(shelfQuery(read({ source: "BEST_SELLER", count: 4 }))).toEqual({
      source: "BEST_SELLER",
      api: "badge=BEST_SELLER&pageSize=4",
      href: "/shop?badge=BEST_SELLER",
    });
    expect(shelfQuery(read({ source: "newest" }))?.href).toBe(
      "/shop?sort=newest",
    );
    expect(
      shelfQuery(read({ source: "collection", collection: "eid-gifts" })),
    ).toEqual({
      source: "collection",
      api: "collection=eid-gifts&pageSize=8",
      href: "/collection/eid-gifts",
    });
    // Nothing odd reaches the API's query string.
    expect(
      shelfQuery(read({ source: "collection", collection: "a&b=c" })),
    ).toBeNull();
    expect(shelfQuery(read({ source: "collection" }))).toBeNull();
  });

  it("has a standard page with a hero and both shelves", () => {
    expect(DEFAULT_SECTIONS.map((s) => s.type)).toEqual([
      "hero",
      "ribbon",
      "products",
      "products",
      "collections",
      "newsletter",
    ]);
    expect(new Set(DEFAULT_SECTIONS.map((s) => s.id)).size).toBe(
      DEFAULT_SECTIONS.length,
    );
  });
});
