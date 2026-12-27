import { describe, expect, it } from "vitest";
import { siteConfig } from "@/site.config";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Brand colours (site.config.ts). Body text must reach 4.5:1 (WCAG AA): if a
// colour change fails here, the new colour makes text hard to read.
const T = siteConfig.brand.colors;

describe("brand contrast", () => {
  it.each([
    ["cocoa", "cream"],
    ["cocoa", "ivory"],
    ["burgundy", "cream"],
    ["burgundy", "ivory"],
    ["ivory", "cocoa"], // primary button label, dark sections
    ["ivory", "burgundy"], // sale badge
    ["cream", "cocoa"], // footer text
    ["ivory", "whatsapp"], // the chat button
  ] as const)("%s on %s reaches 4.5:1", (fg, bg) =>
    expect(ratio(T[fg], T[bg])).toBeGreaterThanOrEqual(4.5),
  );

  it.each(Object.entries(siteConfig.brand.richTextColors))(
    "rich-text colour %s reads as body text on cream and ivory",
    (_name, hex) => {
      expect(ratio(hex, T.cream)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(hex, T.ivory)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("gold on cocoa is readable for the eyebrow labels on dark sections", () =>
    expect(ratio(T.gold, T.cocoa)).toBeGreaterThanOrEqual(4.5));

  it("caramel on cream is NOT body-text safe — large display and borders only", () =>
    expect(ratio(T.caramel, T.cream)).toBeLessThan(4.5));
});
