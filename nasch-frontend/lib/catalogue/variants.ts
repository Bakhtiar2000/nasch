import type { ProductVariantView } from "./types";

export interface Axis {
  key: string;
  name: string;
  options: { value: string; label: string }[];
}

/** The axes a product varies on, in the order its variants list them. */
export function axesOf(variants: ProductVariantView[]): Axis[] {
  const axes = new Map<string, Axis>();
  for (const v of variants)
    for (const o of v.options) {
      const a = axes.get(o.attribute.key) ?? {
        key: o.attribute.key,
        name: o.attribute.name,
        options: [],
      };
      if (!a.options.some((x) => x.value === o.value))
        a.options.push({ value: o.value, label: o.label });
      axes.set(o.attribute.key, a);
    }
  return [...axes.values()];
}

export const selectionOf = (v: ProductVariantView): Record<string, string> =>
  Object.fromEntries(v.options.map((o) => [o.attribute.key, o.value]));

export function findVariant(
  variants: ProductVariantView[],
  sel: Record<string, string>,
) {
  return variants.find((v) =>
    v.options.every((o) => sel[o.attribute.key] === o.value),
  );
}

/** Choosing `value` on `axis`: keep the rest of the selection if that combination exists, else the nearest variant that has `value`. */
export function choose(
  variants: ProductVariantView[],
  current: Record<string, string>,
  axis: string,
  value: string,
): Record<string, string> {
  const next = { ...current, [axis]: value };
  if (findVariant(variants, next)) return next;
  const nearest = variants.find((v) =>
    v.options.some((o) => o.attribute.key === axis && o.value === value),
  );
  return nearest ? selectionOf(nearest) : current;
}

/** Whether `value` on `axis` is a real combination with the rest of the current selection. */
export function isReachable(
  variants: ProductVariantView[],
  current: Record<string, string>,
  axis: string,
  value: string,
) {
  return variants.some(
    (v) =>
      v.options.some((o) => o.attribute.key === axis && o.value === value) &&
      v.options.every(
        (o) => o.attribute.key === axis || current[o.attribute.key] === o.value,
      ),
  );
}
