import { describe, expect, it } from "vitest";
import {
  REFERRAL_KEEP_DAYS,
  referralFromSearch,
  referralRecord,
  storedReferral,
  withoutReferral,
} from "./referral";

const DAY = 86_400_000;

describe("referral links (D-105)", () => {
  it("reads a well-formed code from the address", () => {
    expect(referralFromSearch("?ref=ref-abc234")).toBe("REF-ABC234");
    expect(referralFromSearch("?ref=REF-ABC2O4")).toBeNull(); // no letter O
    expect(referralFromSearch("?ref=WELCOME10")).toBeNull();
    expect(referralFromSearch("?q=x")).toBeNull();
  });

  it("keeps a code for a while, then forgets it", () => {
    const now = Date.UTC(2026, 11, 29);
    const raw = referralRecord("REF-ABC234", now);
    expect(storedReferral(raw, now + DAY)).toBe("REF-ABC234");
    expect(
      storedReferral(raw, now + (REFERRAL_KEEP_DAYS + 1) * DAY),
    ).toBeNull();
    expect(storedReferral("not json", now)).toBeNull();
    expect(storedReferral('{"code":"WELCOME","at":1}', now)).toBeNull();
  });

  it("drops only the ref parameter from the address", () => {
    expect(withoutReferral("?ref=REF-ABC234")).toBe("");
    expect(withoutReferral("?utm_source=wa&ref=REF-ABC234")).toBe(
      "?utm_source=wa",
    );
  });
});
