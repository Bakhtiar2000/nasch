/**
 * Nasch Chocolate storefront configuration: the one place to change the brand's
 * colours, the shop's launch switches and the playful extras.
 *
 * Colours become CSS variables on <html> (app/layout.tsx), which the
 * Tailwind tokens read (`bg-cocoa`, `text-burgundy/70`, …), so a change here
 * restyles the storefront and the console together. `lib/contrast.test.ts`
 * checks the text pairs still reach WCAG AA after a change — run `npm test`.
 */
export const siteConfig = {
  brand: {
    name: "Nasch Chocolate",
    colors: {
      /** Body text, primary buttons, dark sections. */
      cocoa: "#39251f",
      /** Page background. */
      cream: "#f4ebdd",
      /** Cards, inputs, the header. */
      ivory: "#fbf7f0",
      /** Accent for links, sale badges, focus rings — body-text safe. */
      burgundy: "#7a343d",
      /** Warm accent: display text, borders, decoration. NOT for body copy (3.2:1 on cream). */
      caramel: "#b87950",
      /** Hairlines and quiet fills. */
      biscuit: "#d8bda4",
      /** Fine gold details on dark sections (rules, stars, eyebrows). */
      gold: "#c9a15b",
      sage: "#89917a",
      /** Single-series chart marks (≥3:1 on cream and ivory). */
      chart: "#b8652e",
      /** The WhatsApp chat button: a deep WhatsApp green, ivory icon at 4.5:1 or better. */
      whatsapp: "#0f7a40",
    },
    /**
     * The text colours the rich-text editor offers (D-76): brand hues dark
     * enough for body copy (≥4.5:1 on cream and ivory, lib/contrast.test.ts).
     * Stored by name, so a change here recolours every page.
     */
    richTextColors: {
      burgundy: "#7a343d",
      caramel: "#875231",
      gold: "#7a5c22",
      sage: "#566048",
    },
  },

  catalogue: {
    /**
     * We launch with one category (chocolate), so the storefront shows no
     * category navigation, pages or labels, and the console files every new
     * product under `defaultCategorySlug`. Set to true to bring them back.
     */
    categories: false,
    defaultCategorySlug: "chocolates",
    /** Products per page on the shop, search and collection listings. */
    pageSize: 20,
  },

  delight: {
    /**
     * Falling chocolate shavings that pile up along the bottom of the window
     * and melt away. Plays once per visit on the home page (never for visitors who
     * ask for reduced motion); pulling the rope replays it.
     */
    cocoaFlurry: true,
    /**
     * The rope hanging under the header, top right (D-78): pull it down for
     * chocolate rain. The further it is pulled, the heavier the rain; pulling
     * again while it rains makes it heavier still.
     */
    rainRope: true,
    /**
     * Chunk, the chocolate-square mascot (D-82): waves in the home banner, peeks from
     * page banners and the footer, and cheers whenever it rains chocolate.
     */
    mascot: true,
    mascotName: "Chunk",
    /** A truffle hops into the basket when something is added. */
    truffleToBasket: true,
  },
} as const;

export type BrandColor = keyof typeof siteConfig.brand.colors;

/** `:root { --brand-cocoa: …; … }` — the variables the Tailwind theme reads. */
export function brandCss(): string {
  const vars = Object.entries(siteConfig.brand.colors)
    .map(([k, v]) => `--brand-${k}:${v}`)
    .join(";");
  return `:root{${vars}}`;
}
