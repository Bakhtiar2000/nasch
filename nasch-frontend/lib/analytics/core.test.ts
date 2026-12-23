import { describe, expect, it } from "vitest";
import {
  SESSION_IDLE_MS,
  advance,
  optedOut,
  readState,
  touchFrom,
} from "./core";

const now = new Date("2026-12-23T10:00:00Z");
const ids = () => {
  let n = 0;
  return () => (++n).toString(16).padStart(32, "0");
};

describe("touchFrom", () => {
  it("reads UTM parameters", () => {
    expect(
      touchFrom(
        "?utm_source=facebook&utm_medium=cpc&utm_campaign=eid&x=1",
        "",
        "/en",
        "nasch.com.bd",
        now,
      ),
    ).toEqual({
      source: "facebook",
      medium: "cpc",
      campaign: "eid",
      landingPath: "/en",
      at: now.toISOString(),
    });
  });

  it("keeps an outside referrer, ignores our own and none", () => {
    expect(
      touchFrom("", "https://www.google.com/", "/", "nasch.com.bd", now)
        ?.referrer,
    ).toBe("https://www.google.com/");
    expect(
      touchFrom("", "https://www.nasch.com.bd/en", "/", "nasch.com.bd", now),
    ).toBeNull();
    expect(touchFrom("", "", "/", "nasch.com.bd", now)).toBeNull();
  });
});

describe("advance", () => {
  const t0 = now.getTime();
  it("starts a visitor and a session", () => {
    const s = advance(null, null, t0, ids());
    expect(s.visitorId).not.toBe(s.sessionId);
    expect(s.first).toBeUndefined();
  });

  it("keeps the session while active and starts a new one after 30 idle minutes", () => {
    const next = ids();
    const a = advance(null, null, t0, next);
    const b = advance(a, null, t0 + SESSION_IDLE_MS, next);
    expect(b.sessionId).toBe(a.sessionId);
    const c = advance(b, null, t0 + 2 * SESSION_IDLE_MS + 1, next);
    expect(c.sessionId).not.toBe(a.sessionId);
    expect(c.visitorId).toBe(a.visitorId);
  });

  it("keeps the first touch and lets only a real touch replace the last", () => {
    const next = ids();
    const fb = { source: "facebook" };
    const nl = { source: "newsletter" };
    const a = advance(null, fb, t0, next);
    const b = advance(a, null, t0 + 1000, next);
    expect(b.last).toEqual(fb);
    const c = advance(b, nl, t0 + 2000, next);
    expect(c.first).toEqual(fb);
    expect(c.last).toEqual(nl);
  });
});

describe("readState", () => {
  it("drops anything malformed", () => {
    expect(readState(null)).toBeNull();
    expect(readState("{oops")).toBeNull();
    expect(
      readState(
        JSON.stringify({ visitorId: "x", sessionId: "y", lastSeen: 1 }),
      ),
    ).toBeNull();
    const ok = {
      visitorId: "a".repeat(32),
      sessionId: "b".repeat(32),
      lastSeen: 1,
    };
    expect(readState(JSON.stringify(ok))).toEqual(ok);
  });
});

it("honours Global Privacy Control and Do Not Track", () => {
  expect(optedOut({ globalPrivacyControl: true })).toBe(true);
  expect(optedOut({ doNotTrack: "1" })).toBe(true);
  expect(optedOut({ doNotTrack: "0" })).toBe(false);
});
