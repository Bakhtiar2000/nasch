import { describe, expect, it } from "vitest";
import { popupAllowedOn, popupDue, readSeen } from "./popup";

const p = { id: "p1", version: "v1", frequency: "ONCE" as const };
const NOW = Date.UTC(2026, 11, 27, 12);
const seen = (at = NOW - 1000, version = "v1") => ({ id: "p1", version, at });

describe("where the welcome pop-up may show", () => {
  it("keeps out of checkout, sign-in, confirmations and the console", () => {
    for (const path of [
      "/checkout",
      "/login",
      "/register",
      "/forgot-password",
      "/order/NSC-1001",
      "/admin/popups",
      "/newsletter/confirm",
    ])
      expect(popupAllowedOn("ALL", path), path).toBe(false);
  });
  it("shows on the home page only, or on every other page", () => {
    expect(popupAllowedOn("HOME", "/")).toBe(true);
    expect(popupAllowedOn("HOME", "/shop")).toBe(false);
    expect(popupAllowedOn("ALL", "/shop")).toBe(true);
    // A path that merely starts like a quiet one is not quiet.
    expect(popupAllowedOn("ALL", "/orders-and-gifts")).toBe(true);
  });
});

describe("how often", () => {
  it("once: never again for the same version, again after an edit", () => {
    expect(popupDue(p, null, false, NOW)).toBe(true);
    expect(popupDue(p, seen(), false, NOW)).toBe(false);
    expect(popupDue(p, seen(NOW, "v0"), true, NOW)).toBe(true);
    expect(popupDue(p, { ...seen(), id: "other" }, false, NOW)).toBe(true);
  });
  it("each visit: again in a new tab session", () => {
    const s = { ...p, frequency: "SESSION" as const };
    expect(popupDue(s, seen(), true, NOW)).toBe(false);
    expect(popupDue(s, seen(), false, NOW)).toBe(true);
  });
  it("daily: again a day after it was last seen", () => {
    const d = { ...p, frequency: "DAILY" as const };
    expect(popupDue(d, seen(NOW - 60_000), false, NOW)).toBe(false);
    expect(popupDue(d, seen(NOW - 24 * 3600_000), false, NOW)).toBe(true);
  });
  it("reads what the browser stored defensively", () => {
    expect(readSeen(null)).toBeNull();
    expect(readSeen("{oops")).toBeNull();
    expect(readSeen(JSON.stringify({ id: "p1", version: "v1" }))).toBeNull();
    expect(readSeen(JSON.stringify(seen()))).toEqual(seen());
  });
});
