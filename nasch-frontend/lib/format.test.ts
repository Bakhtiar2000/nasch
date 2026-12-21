import { describe, expect, it } from "vitest";
import { formatMoney, formatNumber } from "./format";

describe("formatMoney", () => {
  it("formats whole taka without decimals and keeps paisa when present", () => {
    expect(formatMoney("450.00", "en")).toBe("৳450");
    expect(formatMoney("980.50", "en")).toBe("৳980.50");
    expect(formatMoney(1234567, "en")).toContain("৳");
  });
  it("uses Bengali digits for bn, display only", () => {
    expect(formatMoney("450", "bn")).toBe("৳৪৫০");
    expect(formatNumber(12, "bn")).toBe("১২");
  });
  it("returns nothing for missing or garbage input", () => {
    expect(formatMoney(null, "en")).toBe("");
    expect(formatMoney("abc", "en")).toBe("");
  });
});
