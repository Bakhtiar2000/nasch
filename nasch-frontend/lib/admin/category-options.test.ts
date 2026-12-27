import { describe, expect, it } from "vitest";
import { launchCategory } from "./category-options";
import type { AdminCategory } from "./types";

const cat = (slug: string, o: Partial<AdminCategory> = {}): AdminCategory => ({
  id: slug,
  slug,
  parentId: null,
  imageUrl: null,
  sortOrder: 0,
  isActive: true,
  activeProducts: 0,
  translations: [
    {
      locale: "en",
      name: slug,
      description: null,
      metaTitle: null,
      metaDescription: null,
    },
  ],
  ...o,
});

describe("launchCategory", () => {
  it("files products under the configured category", () => {
    const cats = [cat("pralines"), cat("chocolates", { sortOrder: 5 })];
    expect(launchCategory(cats, "chocolates")?.slug).toBe("chocolates");
  });
  it("falls back to the first active top-level category", () => {
    const cats = [
      cat("hidden", { isActive: false }),
      cat("child", { parentId: "x" }),
      cat("cakes", { sortOrder: 2 }),
      cat("bars", { sortOrder: 1 }),
    ];
    expect(launchCategory(cats, "chocolates")?.slug).toBe("bars");
  });
  it("finds nothing when there are no categories", () =>
    expect(launchCategory([], "chocolates")).toBeUndefined());
});
