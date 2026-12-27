/** Merchandising labels staff put on a product (D-73), in display order. */
export const PRODUCT_BADGES = [
  "BEST_SELLER",
  "NEW_ARRIVAL",
  "LIMITED_EDITION",
  "GIFT_PICK",
] as const;
export type ProductBadge = (typeof PRODUCT_BADGES)[number];

export const BADGE_LABEL: Record<ProductBadge, string> = {
  BEST_SELLER: "Best seller",
  NEW_ARRIVAL: "New",
  LIMITED_EDITION: "Limited edition",
  GIFT_PICK: "Gift pick",
};

/** What each label tells staff in the editor. */
export const BADGE_HINT: Record<ProductBadge, string> = {
  BEST_SELLER: "Also listed under “Best sellers” on the home page",
  NEW_ARRIVAL: "Just added to the range",
  LIMITED_EDITION: "Seasonal or small batch",
  GIFT_PICK: "A good present",
};

/** Known labels only, each once, in display order. */
export const orderBadges = (badges: readonly string[] | null | undefined) =>
  PRODUCT_BADGES.filter((b) => badges?.includes(b));
