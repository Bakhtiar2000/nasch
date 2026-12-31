import {
  AttributeKind,
  AttributeRole,
  FulfilmentMode,
  Locale,
  ProductStatus,
} from 'src/generated/prisma';

/** What a product type says a product of it must/may carry. */
export interface TypeShape {
  attributes: {
    attributeId: string;
    key: string;
    name: string;
    kind: AttributeKind;
    role: AttributeRole;
    isMulti: boolean;
    isRequired: boolean;
    optionIds: Set<string>;
    /** The "None of these" option, if the attribute has one (D-102). */
    noneOptionId?: string;
  }[];
}

export interface DraftVariant {
  id?: string;
  sku: string;
  price: string;
  compareAtPrice?: string | null;
  stockQuantity?: number | null;
  isDefault?: boolean;
  status: ProductStatus;
  options: { attributeId: string; optionId: string }[];
}

export interface DraftValue {
  attributeId: string;
  optionIds?: string[];
  valueNumber?: string | null;
  valueText?: string | null;
  valueBool?: boolean | null;
}

export interface DraftProduct {
  status: ProductStatus;
  fulfilmentMode: FulfilmentMode;
  translations: { locale: Locale; name: string }[];
  variants: DraftVariant[];
  values: DraftValue[];
  images: { url: string; variantSku?: string | null }[];
}

export const MAX_IMAGES = 12;
export const MAX_VARIANTS = 60;

/** Normalises SKUs for comparison: case and surrounding space never make two SKUs different. */
export const skuKey = (sku: string) => sku.trim().toUpperCase();

const num = (v: string) => Number(v);

/**
 * Every reason this product cannot be saved, in plain words — empty when it can.
 * Pure: the service loads the type and calls this, so the rules are unit-tested
 * without a database. The database repeats the cheap ones (unique SKU, one
 * default, non-negative money) as constraints.
 */
export function productProblems(p: DraftProduct, type: TypeShape): string[] {
  const out: string[] = [];

  // --- names ---
  const locales = p.translations.map((t) => t.locale);
  if (new Set(locales).size !== locales.length)
    out.push('Each language may appear once');
  if (!p.translations.some((t) => t.name.trim()))
    out.push('Give the product a name in at least one language');

  // --- variants ---
  if (p.variants.length === 0) out.push('A product needs at least one variant');
  if (p.variants.length > MAX_VARIANTS)
    out.push(`At most ${MAX_VARIANTS} variants`);

  const skus = p.variants.map((v) => skuKey(v.sku));
  if (skus.some((s) => !s)) out.push('Every variant needs a SKU');
  if (new Set(skus).size !== skus.length)
    out.push('SKUs must be unique within the product');

  const defaults = p.variants.filter((v) => v.isDefault).length;
  if (defaults > 1) out.push('Only one variant can be the default');

  const axes = type.attributes.filter(
    (a) => a.role === AttributeRole.VARIANT_AXIS,
  );
  const combos = new Set<string>();
  p.variants.forEach((v, i) => {
    const at = `Variant ${v.sku || i + 1}`;
    const price = num(v.price);
    if (!Number.isFinite(price) || price <= 0)
      out.push(`${at}: price must be greater than zero`);
    if (v.compareAtPrice != null && v.compareAtPrice !== '') {
      const cmp = num(v.compareAtPrice);
      if (!Number.isFinite(cmp) || cmp <= price)
        out.push(`${at}: the compare-at price must be higher than the price`);
    }
    if (p.fulfilmentMode === FulfilmentMode.MADE_TO_ORDER) {
      if (v.stockQuantity != null)
        out.push(`${at}: made-to-order variants carry no stock number`);
    } else if (
      v.stockQuantity == null ||
      !Number.isInteger(v.stockQuantity) ||
      v.stockQuantity < 0
    ) {
      out.push(`${at}: stock must be a whole number, zero or more`);
    }

    // exactly one option per axis the type declares, and no others
    const chosen = new Map<string, string>();
    for (const o of v.options) {
      if (chosen.has(o.attributeId))
        out.push(`${at}: chose two options for one axis`);
      chosen.set(o.attributeId, o.optionId);
    }
    for (const axis of axes) {
      const opt = chosen.get(axis.attributeId);
      if (!opt) out.push(`${at}: choose a ${axis.name}`);
      else if (!axis.optionIds.has(opt))
        out.push(`${at}: invalid ${axis.name}`);
    }
    for (const a of chosen.keys())
      if (!axes.some((x) => x.attributeId === a))
        out.push(`${at}: this product type has no such variant axis`);
    combos.add(axes.map((x) => chosen.get(x.attributeId) ?? '-').join('|'));
  });
  if (axes.length && combos.size !== p.variants.length)
    out.push('Two variants have the same combination of options');
  if (!axes.length && p.variants.length > 1)
    out.push(
      'This product type has no variant axes, so it can have one variant only',
    );

  // --- descriptive attributes ---
  const byAttr = new Map(type.attributes.map((a) => [a.attributeId, a]));
  const seen = new Set<string>();
  for (const val of p.values) {
    const a = byAttr.get(val.attributeId);
    if (!a || a.role !== AttributeRole.DESCRIPTIVE) {
      out.push('An attribute value does not belong to this product type');
      continue;
    }
    if (seen.has(val.attributeId)) out.push(`${a.name} is given twice`);
    seen.add(val.attributeId);
    if (a.kind === AttributeKind.SELECT) {
      const ids = val.optionIds ?? [];
      if (!ids.length) out.push(`${a.name}: choose a value`);
      if (ids.length > 1 && !a.isMulti)
        out.push(`${a.name}: only one value allowed`);
      if (ids.some((id) => !a.optionIds.has(id)))
        out.push(`${a.name}: invalid value`);
      if (a.noneOptionId && ids.length > 1 && ids.includes(a.noneOptionId))
        out.push(
          `${a.name}: "None of these" cannot be combined with other values`,
        );
    } else if (a.kind === AttributeKind.NUMBER) {
      if (val.valueNumber == null || !Number.isFinite(num(val.valueNumber)))
        out.push(`${a.name}: enter a number`);
    } else if (a.kind === AttributeKind.TEXT) {
      if (!val.valueText?.trim()) out.push(`${a.name}: enter text`);
    } else if (val.valueBool == null) out.push(`${a.name}: choose yes or no`);
  }
  for (const a of type.attributes)
    if (
      a.role === AttributeRole.DESCRIPTIVE &&
      a.isRequired &&
      !seen.has(a.attributeId)
    )
      out.push(`${a.name} is required for this product type`);

  // --- images ---
  if (p.images.length > MAX_IMAGES) out.push(`At most ${MAX_IMAGES} images`);
  for (const img of p.images)
    if (img.variantSku && !skus.includes(skuKey(img.variantSku)))
      out.push('An image points at a variant that is not in this product');

  // --- going live ---
  if (p.status === ProductStatus.ACTIVE) {
    const live = p.variants.filter((v) => v.status === ProductStatus.ACTIVE);
    if (!live.length) out.push('Publish needs at least one active variant');
    const def = p.variants.find((v) => v.isDefault) ?? p.variants[0];
    if (def && def.status !== ProductStatus.ACTIVE)
      out.push('The default variant must be active to publish');
  }
  return out;
}

/** The default variant is exactly one: the chosen one, else the first active, else the first. */
export function withDefaultVariant<
  T extends { isDefault?: boolean; status: ProductStatus },
>(variants: T[]): T[] {
  if (variants.some((v) => v.isDefault)) return variants;
  const pick =
    variants.find((v) => v.status === ProductStatus.ACTIVE) ?? variants[0];
  return variants.map((v) => ({ ...v, isDefault: v === pick }));
}

/** The first image a card shows: the default variant's own, else the first product image. */
export function cardImage<
  T extends { variantId: string | null; sortOrder: number; url: string },
>(images: T[], defaultVariantId: string | null): string | null {
  const sorted = [...images].sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    sorted.find((i) => i.variantId === null)?.url ??
    sorted.find((i) => i.variantId === defaultVariantId)?.url ??
    sorted[0]?.url ??
    null
  );
}
