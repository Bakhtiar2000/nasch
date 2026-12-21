/**
 * Slugs for the shop's catalogue: categories, brands and products.
 *
 * The console used to be the only thing that made them, in the browser, and
 * the API stored whatever arrived. A slug the console does not send is now
 * made here from the name; one it does send is kept as typed, so an
 * existing URL never changes under a shop.
 *
 * Letters in any script survive (a Bangla name keeps its letters rather than
 * collapsing to nothing); everything else becomes a single hyphen.
 */
export function slugify(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/, '');
}

/**
 * The first free slug for `name`: `summer-sale`, then `summer-sale-2`, … —
 * `taken` answers whether one is in use in this shop. A name with no letters
 * or digits at all falls back to `fallback`.
 */
export async function uniqueSlug(
  name: string,
  taken: (slug: string) => Promise<boolean>,
  fallback = 'item',
): Promise<string> {
  const base = slugify(name) || fallback;
  if (!(await taken(base))) return base;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${base}-${n}`;
    if (!(await taken(candidate))) return candidate;
  }
  // A thousand namesakes is not a catalogue anyone runs; make it unique anyway.
  return `${base}-${Date.now().toString(36)}`;
}
