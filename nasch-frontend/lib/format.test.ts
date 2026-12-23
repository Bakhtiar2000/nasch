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

describe("formatDhakaDateTime", () => {
  it("prints Dhaka wall-clock time, the same everywhere", () => {
    expect(formatDhakaDateTime("2026-12-24T04:00:00.000Z", "en")).toBe(
      "24 Dec, 10:00",
    );
    expect(formatDhakaDateTime("2026-12-31T20:30:00.000Z", "en")).toBe(
      "1 Jan, 02:30",
    );
    expect(formatDhakaDateTime("2026-12-24T04:05:00.000Z", "bn")).toBe(
      "২৪ ডিসে, ১০:০৫",
    );
    expect(formatDhakaDateTime("nonsense", "en")).toBe("");
  });
});

describe("discountLabel", () => {
  it("speaks both languages", () => {
    expect(discountLabel("PERCENT", "20.00")).toBe("20% off");
    expect(discountLabel("FIXED", "150")).toBe("৳150 off");
    expect(discountLabel("FIXED", "99.5")).toBe("৳99.50 off");
    expect(discountLabel("PERCENT", 15, "bn")).toBe("১৫% ছাড়");
  });
});

describe("formatDhakaDate", () => {
  it("uses the Dhaka calendar day", () => {
    // 20:00 UTC on 31 Dec is 02:00 on 1 Jan in Dhaka.
    expect(formatDhakaDate("2026-12-31T20:00:00Z", "en")).toBe("1 Jan 2027");
    expect(formatDhakaDate("2026-12-24T04:00:00Z", "bn")).toBe("২৪ ডিসে ২০২৬");
    expect(formatDhakaDate("nonsense", "en")).toBe("");
  });
});
