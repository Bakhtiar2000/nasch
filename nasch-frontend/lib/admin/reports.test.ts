import { describe, expect, it } from "vitest";
import {
  axisLabel,
  dhakaToday,
  niceTicks,
  presetRange,
  reportParams,
  shortDay,
} from "./reports";

// 20:00 UTC on 23 Dec is already 24 Dec in Dhaka.
const now = new Date("2026-12-23T20:00:00Z");

describe("ranges", () => {
  it("uses the Dhaka calendar", () => {
    expect(dhakaToday(now)).toBe("2026-12-24");
    expect(presetRange("yesterday", now)).toEqual({
      from: "2026-12-23",
      to: "2026-12-23",
    });
    expect(presetRange("last7", now)).toEqual({
      from: "2026-12-18",
      to: "2026-12-24",
    });
    expect(presetRange("thisMonth", now)).toEqual({
      from: "2026-12-01",
      to: "2026-12-24",
    });
    expect(presetRange("lastMonth", now)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(presetRange("lastMonth", new Date("2027-01-05T00:00:00Z"))).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });
});

describe("niceTicks", () => {
  it("covers the data with round steps from zero", () => {
    expect(niceTicks(0, 950)).toEqual([0, 200, 400, 600, 800, 1000]);
    expect(niceTicks(0, 3)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(0, 0)).toEqual([0, 1]);
    expect(niceTicks(0, 2, 4, true)).toEqual([0, 1, 2]);
    expect(niceTicks(0, 2)).toEqual([0, 0.5, 1, 1.5, 2]);
  });
  it("includes negatives below the baseline", () => {
    const t = niceTicks(-200, 1000);
    expect(t[0]).toBeLessThanOrEqual(-200);
    expect(t).toContain(0);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(1000);
  });
});

it("formats axis labels and days", () => {
  expect(axisLabel(2000, 8000)).toBe("2,000");
  expect(axisLabel(20000, 40000)).toBe("20K");
  expect(axisLabel(0, 40000)).toBe("0");
  expect(axisLabel(1_500_000, 2_000_000)).toBe("1.5M");
  expect(shortDay("2025-03-02")).toBe("2 Mar");
  expect(
    reportParams({ from: "a", to: "b", source: "", campaign: "c" }),
  ).toEqual({ from: "a", to: "b", campaign: "c" });
});
