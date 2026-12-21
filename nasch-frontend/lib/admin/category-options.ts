import type { AdminCategory } from "./types";

export const categoryName = (c: AdminCategory) =>
  c.translations.find((t) => t.locale === "en")?.name ??
  c.translations[0]?.name ??
  c.slug;

/** Flat, depth-first list with a depth for indenting a select. */
export function categoryOptions(
  cats: AdminCategory[],
): { id: string; label: string; depth: number }[] {
  const out: { id: string; label: string; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    cats
      .filter((c) => c.parentId === parent)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((c) => {
        out.push({ id: c.id, label: categoryName(c), depth });
        walk(c.id, depth + 1);
      });
  };
  walk(null, 0);
  return out;
}
