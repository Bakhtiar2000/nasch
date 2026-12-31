import { describe, expect, it } from "vitest";
import {
  emptyProduct,
  emptyVariant,
  formProblems,
  fromServer,
  toPayload,
} from "./product-form";
import type { ProductType } from "./types";

const type = {
  id: "t",
  name: "Chocolate",
  nameBn: null,
  isActive: true,
  attributes: [
    {
      attributeId: "w",
      isRequired: true,
      isFilterable: true,
      sortOrder: 0,
      attribute: {
        id: "w",
        key: "weight",
        name: "Weight",
        nameBn: null,
        kind: "SELECT",
        role: "VARIANT_AXIS",
        isMulti: false,
        unit: null,
        options: [],
      },
    },
    {
      attributeId: "c",
      isRequired: false,
      isFilterable: true,
      sortOrder: 1,
      attribute: {
        id: "c",
        key: "cocoa",
        name: "Cocoa",
        nameBn: null,
        kind: "NUMBER",
        role: "DESCRIPTIVE",
        isMulti: false,
        unit: "%",
        options: [],
      },
    },
    {
      attributeId: "a",
      isRequired: false,
      isFilterable: true,
      sortOrder: 2,
      attribute: {
        id: "a",
        key: "allergens",
        name: "Allergens",
        nameBn: null,
        kind: "SELECT",
        role: "DESCRIPTIVE",
        isMulti: true,
        unit: null,
        options: [],
      },
    },
  ],
} as ProductType;

const filled = () => {
  const f = emptyProduct();
  f.categoryId = "cat";
  f.productTypeId = "t";
  f.translations.en.name = "Dark 70";
  f.variants = [
    {
      ...emptyVariant(true),
      sku: "D-1",
      price: "450",
      costPrice: "200",
      options: { w: "o1", c: "ignored" },
    },
  ];
  f.attributes = {
    c: { optionIds: [], valueNumber: "70", valueText: "", valueBool: null },
    a: { optionIds: ["milk"], valueNumber: "", valueText: "", valueBool: null },
  };
  return f;
};

describe("toPayload", () => {
  it("sends only axes as variant options and typed attribute values", () => {
    const p = toPayload(filled(), type, true);
    expect(p.variants[0].options).toEqual([
      { attributeId: "w", optionId: "o1" },
    ]);
    expect(p.attributes).toEqual([
      { attributeId: "c", valueNumber: "70" },
      { attributeId: "a", optionIds: ["milk"] },
    ]);
    expect(p.translations).toEqual([
      expect.objectContaining({ locale: "en", name: "Dark 70" }),
    ]);
  });
  it("omits cost price when the editor may not see it", () => {
    expect("costPrice" in toPayload(filled(), type, false).variants[0]).toBe(
      false,
    );
    expect(toPayload(filled(), type, true).variants[0].costPrice).toBe("200");
  });
  it("sends the hide-from-search-engines switch (D-84)", () => {
    expect(toPayload(filled(), type, true).noindex).toBe(false);
    const f = filled();
    f.noindex = true;
    expect(toPayload(f, type, true).noindex).toBe(true);
  });
  it("sends no stock number for made-to-order", () => {
    const f = filled();
    f.fulfilmentMode = "MADE_TO_ORDER";
    expect(toPayload(f, type, true).variants[0].stockQuantity).toBeNull();
  });
});

describe("formProblems", () => {
  it("passes a complete form", () =>
    expect(formProblems(filled())).toEqual([]));
  it("flags the usual mistakes", () => {
    const f = filled();
    f.variants.push({ ...emptyVariant(), sku: "d-1", price: "12.345" });
    const p = formProblems(f).join(" | ");
    expect(p).toMatch(/SKUs must be unique/);
    expect(p).toMatch(/Variant 2: enter a price/);
    f.variants[0].compareAtPrice = "400";
    expect(formProblems(f).join()).toMatch(/compare-at/);
  });
  it("needs a name, category and type", () => {
    expect(formProblems(emptyProduct()).length).toBeGreaterThanOrEqual(3);
  });
});

describe("fromServer", () => {
  it("round-trips the editable shape", () => {
    const f = fromServer({
      id: "p",
      slug: "s",
      categoryId: "c",
      productTypeId: "t",
      status: "ACTIVE",
      fulfilmentMode: "STOCKED",
      leadTimeHours: 0,
      shelfLifeDays: 30,
      isFeatured: true,
      trackBatches: true,
      translations: [{ locale: "en", name: "X", shortDescription: null }],
      variants: [
        {
          id: "v",
          sku: "S",
          price: "450",
          compareAtPrice: null,
          stockQuantity: 3,
          lowStockThreshold: 5,
          weightGrams: 0,
          isDefault: true,
          status: "ACTIVE",
          options: [{ attributeId: "w", optionId: "o" }],
        },
      ],
      images: [{ url: "/m/a.png", altEn: null, altBn: null, variantSku: null }],
      attributes: [
        {
          attributeId: "c",
          optionIds: [],
          valueNumber: "70",
          valueText: null,
          valueBool: null,
        },
      ],
    });
    expect(f.variants[0].options).toEqual({ w: "o" });
    expect(f.translations.en.name).toBe("X");
    expect(Object.keys(f.translations)).toEqual(["en"]);
    expect(f.shelfLifeDays).toBe("30");
    expect(f.trackBatches).toBe(true);
  });
});
