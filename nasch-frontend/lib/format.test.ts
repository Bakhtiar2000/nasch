import { describe, expect, it } from "vitest";
import {
  discountLabel,
  formatDhakaDate,
  formatDhakaDateTime,
  formatMoney,
  formatNumber,
} from "./format";

describe("formatMoney", () => {
  it("formats whole taka without decimals and keeps paisa when present", () => {
    expect(formatMoney("450.00")).toBe("৳450");
    expect(formatMoney("980.50")).toBe("৳980.50");
    expect(formatMoney(1234567)).toContain("৳");
  });
  it("formats plain counts", () => {
    expect(formatNumber(12)).toBe("12");
  });
  it("returns nothing for missing or garbage input", () => {
    expect(formatMoney(null)).toBe("");
    expect(formatMoney("abc")).toBe("");
  });
});

describe("formatDhakaDateTime", () => {
  it("prints Dhaka wall-clock time, the same everywhere", () => {
    expect(formatDhakaDateTime("2026-12-24T04:00:00.000Z")).toBe(
      "24 Dec, 10:00",
    );
    expect(formatDhakaDateTime("2026-12-31T20:30:00.000Z")).toBe(
      "1 Jan, 02:30",
    );
    expect(formatDhakaDateTime("nonsense")).toBe("");
  });
});

describe("discountLabel", () => {
  it("reads as an amount off", () => {
    expect(discountLabel("PERCENT", "20.00")).toBe("20% off");
    expect(discountLabel("FIXED", "150")).toBe("৳150 off");
    expect(discountLabel("FIXED", "99.5")).toBe("৳99.50 off");
  });
});

describe("formatDhakaDate", () => {
  it("uses the Dhaka calendar day", () => {
    // 20:00 UTC on 31 Dec is 02:00 on 1 Jan in Dhaka.
    expect(formatDhakaDate("2026-12-31T20:00:00Z")).toBe("1 Jan 2027");
    expect(formatDhakaDate("nonsense")).toBe("");
  });
});
