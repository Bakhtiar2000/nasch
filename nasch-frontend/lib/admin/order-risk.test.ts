import { describe, expect, it } from "vitest";
import { points, riskBadge } from "./order-risk";

describe("order risk labels (D-91)", () => {
  it("badges only scores worth a look", () => {
    expect(riskBadge(null)).toBeNull();
    expect(riskBadge(undefined)).toBeNull();
    expect(riskBadge(19)).toBeNull();
    expect(riskBadge(20)).toEqual({ label: "Risk 20", tone: "warn" });
    expect(riskBadge(50)).toEqual({ label: "High risk 50", tone: "bad" });
  });

  it("signs points", () => {
    expect(points(35)).toBe("+35");
    expect(points(-30)).toBe("−30");
  });
});
