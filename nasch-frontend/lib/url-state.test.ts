import { describe, expect, it } from "vitest";
import { readUrlState, urlStateHref } from "./url-state";

const defaults = { status: "PENDING", q: "", page: "1" };
const at = { pathname: "/admin/reviews", search: "", hash: "" };

describe("readUrlState", () => {
  it("reads the keys it owns and ignores the rest", () => {
    expect(
      readUrlState(new URLSearchParams("status=APPROVED&tab=x"), defaults),
    ).toEqual({ status: "APPROVED", q: "", page: "1" });
  });
  it("keeps an empty value that differs from the default (All)", () => {
    expect(readUrlState(new URLSearchParams("status="), defaults).status).toBe(
      "",
    );
  });
});

describe("urlStateHref", () => {
  it("leaves defaults out of the address", () => {
    expect(urlStateHref(at, { ...defaults }, defaults)).toBe("/admin/reviews");
    expect(urlStateHref(at, { ...defaults, page: "3" }, defaults)).toBe(
      "/admin/reviews?page=3",
    );
  });
  it("keeps parameters it does not own, and the hash", () => {
    expect(
      urlStateHref(
        { ...at, search: "?tab=x&page=2", hash: "#top" },
        { ...defaults, q: "nuts" },
        defaults,
      ),
    ).toBe("/admin/reviews?tab=x&q=nuts#top");
  });
  it("round-trips through the address", () => {
    const state = { status: "", q: "dark chocolate", page: "2" };
    const href = urlStateHref(at, state, defaults);
    const search = new URL(href, "https://x.test").searchParams;
    expect(readUrlState(search, defaults)).toEqual(state);
  });
});
