import { describe, expect, it } from "vitest";
import {
  bannerSchema,
  blockProblem,
  blocksProblem,
  contentSchema,
  hrefOk,
  MAX_MENU_ITEMS,
  menuProblem,
  move,
  newBlock,
  redirectSchema,
  toBannerBody,
} from "./content";

describe("block editing", () => {
  it("starts each block type empty, and flags it until filled", () => {
    for (const t of [
      "heading",
      "paragraph",
      "list",
      "quote",
      "image",
      "link",
      "faq",
    ] as const) {
      const b = newBlock(t);
      expect(b.type).toBe(t);
      expect(blockProblem(b)).not.toBeNull();
    }
    expect(blockProblem({ type: "paragraph", text: "Hello" })).toBeNull();
    expect(
      blockProblem({ type: "image", url: "https://m/x.webp", alt: "" }),
    ).toMatch(/Describe/);
    expect(
      blockProblem({ type: "link", label: "Shop", href: "javascript:x" }),
    ).toMatch(/path/);
  });

  it("names the language and block of the first problem", () => {
    expect(
      blocksProblem(
        [{ type: "paragraph", text: "ঠিক" }],
        [
          { type: "heading", text: "Fine", level: 2 },
          { type: "list", items: ["a", " "], ordered: false },
        ],
      ),
    ).toBe("English, block 2: Fill in or remove empty items");
    expect(blocksProblem([], [])).toBeNull();
  });

  it("moves a block within bounds only", () => {
    expect(move(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    const same = ["a", "b"];
    expect(move(same, 0, -1)).toBe(same);
    expect(move(same, 1, 1)).toBe(same);
  });
});

describe("addresses", () => {
  it("accepts site paths and https links only", () => {
    expect(hrefOk("/shop?sort=newest")).toBe(true);
    expect(hrefOk("https://facebook.com/nasch")).toBe(true);
    for (const bad of ["//evil.test", "javascript:x", "http://a.test", "shop"])
      expect(hrefOk(bad)).toBe(false);
  });
});

describe("forms", () => {
  const page = {
    slug: " Our-Story ",
    titleBn: "আমাদের গল্প",
    titleEn: "Our story",
    summaryBn: "",
    summaryEn: "",
    coverUrl: "",
    showInFooter: true,
  };

  it("normalises the address and rejects odd ones", () => {
    expect(contentSchema.parse(page).slug).toBe("our-story");
    expect(contentSchema.safeParse({ ...page, slug: "our--story" }).success).toBe(
      false,
    );
    expect(contentSchema.safeParse({ ...page, slug: "গল্প" }).success).toBe(true);
  });

  const banner = {
    placement: "HERO" as const,
    titleBn: "উৎসব",
    titleEn: "Festive",
    textBn: "",
    textEn: "",
    ctaBn: "",
    ctaEn: "Shop",
    href: "/collection/festive",
    imageUrl: "",
    startsAt: "2026-12-24T10:00",
    endsAt: "",
    isActive: true,
    sortOrder: 0,
  };

  it("reads banner times as Dhaka time and needs an address for a button", () => {
    const v = bannerSchema.parse(banner);
    expect(toBannerBody(v)).toMatchObject({
      startsAt: "2026-12-24T04:00:00.000Z",
      endsAt: null,
    });
    expect(bannerSchema.safeParse({ ...banner, href: "" }).success).toBe(false);
    expect(
      bannerSchema.safeParse({ ...banner, endsAt: "2026-12-24T09:00" }).success,
    ).toBe(false);
  });

  it("checks both ends of a redirect", () => {
    expect(
      redirectSchema.safeParse({
        fromPath: "/product/old",
        toPath: "/product/new",
        permanent: true,
      }).success,
    ).toBe(true);
    expect(
      redirectSchema.safeParse({
        fromPath: "/old?x=1",
        toPath: "/new",
        permanent: true,
      }).success,
    ).toBe(false);
  });
});

describe("menus (D-58)", () => {
  const link = { labelBn: "উপহার", labelEn: "Gifts", href: "/collection/eid" };

  it("accepts paths and https addresses, naming the bad row", () => {
    expect(menuProblem([link, { ...link, href: "https://wa.me/880" }])).toBeNull();
    expect(menuProblem([])).toBeNull();
    expect(menuProblem([link, { ...link, href: "javascript:alert(1)" }])).toBe(
      "Link 2: Use a path like /shop or an https:// address",
    );
    expect(menuProblem([{ ...link, labelBn: "  " }])).toBe(
      "Link 1: Give a Bengali label",
    );
  });

  it("caps the menu's length", () => {
    expect(menuProblem(Array(MAX_MENU_ITEMS + 1).fill(link))).toMatch(
      /at most 12/,
    );
  });
});
