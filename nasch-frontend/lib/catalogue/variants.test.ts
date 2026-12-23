import { describe, expect, it } from "vitest";
import {
  axesOf,
  choose,
  findVariant,
  isReachable,
  selectionOf,
} from "./variants";
import type { ProductVariantView } from "./types";

const v = (
  id: string,
  opts: [string, string][],
  inStock = true,
): ProductVariantView => ({
  id,
  sku: id,
  price: "100",
  compareAtPrice: null,
  onSale: false,
  saleEndsAt: null,
  inStock,
  lowStock: false,
  weightGrams: 0,
  isDefault: false,
  options: opts.map(([k, val]) => ({
    attribute: { key: k, name: k },
    value: val,
    label: val,
  })),
});
const variants = [
  v("a", [
    ["size", "s"],
    ["flavour", "x"],
  ]),
  v("b", [
    ["size", "l"],
    ["flavour", "x"],
  ]),
  v("c", [
    ["size", "l"],
    ["flavour", "y"],
  ]),
];

describe("variant selection", () => {
  it("derives axes in order", () =>
    expect(axesOf(variants).map((a) => [a.key, a.options.length])).toEqual([
      ["size", 2],
      ["flavour", 2],
    ]));
  it("finds the exact combination", () =>
    expect(findVariant(variants, { size: "l", flavour: "y" })?.id).toBe("c"));
  it("keeps the other axis when the combination exists", () =>
    expect(choose(variants, selectionOf(variants[1]), "flavour", "y")).toEqual({
      size: "l",
      flavour: "y",
    }));
  it("falls back to the nearest variant when it does not", () =>
    expect(choose(variants, selectionOf(variants[0]), "flavour", "y")).toEqual({
      size: "l",
      flavour: "y",
    }));
  it("reports unreachable options", () => {
    expect(
      isReachable(variants, { size: "s", flavour: "x" }, "flavour", "y"),
    ).toBe(false);
    expect(
      isReachable(variants, { size: "l", flavour: "x" }, "flavour", "y"),
    ).toBe(true);
  });
});
