import { orderBadges } from "@/lib/catalogue/badges";
import { z } from "zod";
import type { Attribute, ProductForm, ProductType, VariantForm } from "./types";

const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
const emptyT = () => ({
  name: "",
  shortDescription: "",
  description: "",
  storageInstructions: "",
  metaTitle: "",
  metaDescription: "",
});

export const emptyVariant = (isDefault = false): VariantForm => ({
  sku: "",
  price: "",
  compareAtPrice: "",
  costPrice: "",
  stockQuantity: "0",
  lowStockThreshold: "5",
  weightGrams: "0",
  isDefault,
  status: "ACTIVE",
  options: {},
});

export const emptyProduct = (): ProductForm => ({
  slug: "",
  categoryId: "",
  productTypeId: "",
  status: "DRAFT",
  fulfilmentMode: "STOCKED",
  leadTimeHours: "0",
  shelfLifeDays: "",
  trackBatches: false,
  isFeatured: false,
  badges: [],
  noindex: false,
  translations: { en: emptyT() },
  variants: [emptyVariant(true)],
  images: [],
  attributes: {},
});

// Server payload shape is validated by the backend; the mapper reads it loosely.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>;

/** Server product → form state. Cost price arrives only if the caller may see it. */
export function fromServer(p: Rec): ProductForm {
  const tr = () => {
    const t = (p.translations as Rec[]).find((x) => x.locale === "en");
    return t
      ? {
          name: t.name ?? "",
          shortDescription: t.shortDescription ?? "",
          description: t.description ?? "",
          storageInstructions: t.storageInstructions ?? "",
          metaTitle: t.metaTitle ?? "",
          metaDescription: t.metaDescription ?? "",
        }
      : emptyT();
  };
  return {
    id: p.id,
    slug: p.slug,
    categoryId: p.categoryId,
    productTypeId: p.productTypeId,
    status: p.status,
    fulfilmentMode: p.fulfilmentMode,
    leadTimeHours: String(p.leadTimeHours ?? 0),
    shelfLifeDays: p.shelfLifeDays ? String(p.shelfLifeDays) : "",
    trackBatches: !!p.trackBatches,
    isFeatured: !!p.isFeatured,
    badges: orderBadges(p.badges),
    noindex: !!p.noindex,
    translations: { en: tr() },
    variants: (p.variants as Rec[]).map((v) => ({
      id: v.id,
      sku: v.sku,
      price: String(v.price),
      compareAtPrice: v.compareAtPrice ? String(v.compareAtPrice) : "",
      costPrice: v.costPrice ? String(v.costPrice) : "",
      stockQuantity: v.stockQuantity == null ? "" : String(v.stockQuantity),
      lowStockThreshold: String(v.lowStockThreshold),
      weightGrams: String(v.weightGrams),
      isDefault: v.isDefault,
      status: v.status,
      options: Object.fromEntries(
        (v.options as Rec[]).map((o) => [o.attributeId, o.optionId]),
      ),
    })),
    images: (p.images as Rec[]).map((i) => ({
      url: i.url,
      altEn: i.altEn ?? "",
      variantSku: i.variantSku ?? "",
    })),
    attributes: Object.fromEntries(
      (p.attributes as Rec[]).map((a) => [
        a.attributeId,
        {
          optionIds: a.optionIds,
          valueNumber: a.valueNumber ?? "",
          valueText: a.valueText ?? "",
          valueBool: a.valueBool,
        },
      ]),
    ),
  };
}

const blank = (s: string) => s.trim() === "";

/** Form state → API body. `withCosts` is false for editors who may not see cost price (it is then omitted). */
export function toPayload(
  f: ProductForm,
  type: ProductType | undefined,
  withCosts: boolean,
) {
  const axes =
    type?.attributes
      .filter((a) => a.attribute.role === "VARIANT_AXIS")
      .map((a) => a.attributeId) ?? [];
  const descriptive =
    type?.attributes.filter((a) => a.attribute.role === "DESCRIPTIVE") ?? [];
  const made = f.fulfilmentMode === "MADE_TO_ORDER";
  // English only (D-72): a save keeps no Bengali row.
  const translations = (["en"] as const)
    .filter((l) => !blank(f.translations[l].name))
    .map((l) => {
      const t = f.translations[l];
      return {
        locale: l,
        name: t.name.trim(),
        shortDescription: t.shortDescription.trim() || undefined,
        description: t.description.trim() || undefined,
        storageInstructions: t.storageInstructions.trim() || undefined,
        metaTitle: t.metaTitle.trim() || undefined,
        metaDescription: t.metaDescription.trim() || undefined,
      };
    });
  return {
    ...(f.slug.trim() && { slug: f.slug.trim() }),
    categoryId: f.categoryId,
    productTypeId: f.productTypeId,
    status: f.status,
    fulfilmentMode: f.fulfilmentMode,
    leadTimeHours: Number(f.leadTimeHours) || 0,
    shelfLifeDays: blank(f.shelfLifeDays) ? null : Number(f.shelfLifeDays),
    isFeatured: f.isFeatured,
    badges: orderBadges(f.badges),
    noindex: f.noindex,
    trackBatches: f.fulfilmentMode === "STOCKED" && f.trackBatches,
    translations,
    variants: f.variants.map((v) => ({
      ...(v.id && { id: v.id }),
      sku: v.sku.trim(),
      price: v.price.trim(),
      compareAtPrice: blank(v.compareAtPrice) ? null : v.compareAtPrice.trim(),
      ...(withCosts && {
        costPrice: blank(v.costPrice) ? null : v.costPrice.trim(),
      }),
      stockQuantity: made ? null : Number(v.stockQuantity || 0),
      lowStockThreshold: Number(v.lowStockThreshold) || 0,
      weightGrams: Number(v.weightGrams) || 0,
      isDefault: v.isDefault,
      status: v.status,
      options: axes
        .filter((a) => v.options[a])
        .map((a) => ({ attributeId: a, optionId: v.options[a] })),
    })),
    images: f.images.map((i) => ({
      url: i.url,
      altEn: i.altEn.trim() || undefined,
      variantSku: i.variantSku.trim() || null,
    })),
    attributes: descriptive.flatMap((d): Record<string, unknown>[] => {
      const v = f.attributes[d.attributeId];
      if (!v) return [];
      const a: Attribute = d.attribute;
      if (a.kind === "SELECT")
        return v.optionIds.length
          ? [{ attributeId: a.id, optionIds: v.optionIds }]
          : [];
      if (a.kind === "NUMBER")
        return blank(v.valueNumber)
          ? []
          : [{ attributeId: a.id, valueNumber: v.valueNumber.trim() }];
      if (a.kind === "TEXT")
        return blank(v.valueText)
          ? []
          : [{ attributeId: a.id, valueText: v.valueText.trim() }];
      return v.valueBool === null
        ? []
        : [{ attributeId: a.id, valueBool: v.valueBool }];
    }),
  };
}

const money = z.string().trim().regex(MONEY, "money");
const variantSchema = z.object({
  sku: z.string().trim().min(1, "sku"),
  price: money,
  compareAtPrice: z.union([z.literal(""), money]),
  costPrice: z.union([z.literal(""), money]),
});

/** Quick client-side checks, shown before a round trip; the backend remains the authority. */
export function formProblems(f: ProductForm): string[] {
  const out: string[] = [];
  if (!f.categoryId) out.push("Choose a category");
  if (!f.productTypeId) out.push("Choose a product type");
  if (blank(f.translations.en.name)) out.push("Give the product a name");
  if (!f.variants.length) out.push("Add at least one variant");
  const skus = f.variants.map((v) => v.sku.trim().toUpperCase());
  if (new Set(skus).size !== skus.length) out.push("SKUs must be unique");
  f.variants.forEach((v, i) => {
    const r = variantSchema.safeParse(v);
    if (!r.success) {
      const k = r.error.issues[0].message;
      out.push(
        `Variant ${i + 1}: ${k === "sku" ? "enter a SKU" : "enter a price like 450 or 450.50"}`,
      );
    } else if (
      !blank(v.compareAtPrice) &&
      Number(v.compareAtPrice) <= Number(v.price)
    )
      out.push(`Variant ${i + 1}: compare-at must be higher than the price`);
    if (f.fulfilmentMode === "STOCKED" && !/^\d+$/.test(v.stockQuantity))
      out.push(`Variant ${i + 1}: stock must be a whole number`);
  });
  if (f.variants.filter((v) => v.isDefault).length > 1)
    out.push("Only one variant can be the default");
  return out;
}
