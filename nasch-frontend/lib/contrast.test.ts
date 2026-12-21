import { describe, expect, it } from "vitest";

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

// Brand tokens (app/globals.css). Body text must reach 4.5:1 (WCAG AA).
const T = {
  cocoa: "#39251f",
  cream: "#f4ebdd",
  ivory: "#fbf7f0",
  burgundy: "#7a343d",
  caramel: "#b87950",
};

describe("brand contrast", () => {
  it.each([
    ["cocoa", "cream"],
    ["cocoa", "ivory"],
    ["burgundy", "cream"],
    ["burgundy", "ivory"],
    ["ivory", "cocoa"], // primary button label
  ] as const)("%s on %s reaches 4.5:1", (fg, bg) =>
    expect(ratio(T[fg], T[bg])).toBeGreaterThanOrEqual(4.5),
  );

  it("caramel on cream is NOT body-text safe — large display and borders only", () =>
    expect(ratio(T.caramel, T.cream)).toBeLessThan(4.5));
});
