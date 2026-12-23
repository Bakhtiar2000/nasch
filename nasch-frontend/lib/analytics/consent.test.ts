import { describe, expect, it } from "vitest";
import {
  allowedVendors,
  cleanLocation,
  cleanPath,
  cleanReferrer,
  consentMode,
  consentOf,
  gaEvent,
  isPrivate,
  metaEvent,
  needsChoice,
  purchaseEvents,
  readConsent,
  safeTerm,
  tagsFrom,
} from "./consent";

const NOW = Date.parse("2026-12-23T00:00:00Z");
const all = { ga4: "G-ABC1234", gtm: "GTM-XYZ123", metaPixel: "1234567890" };

describe("tags", () => {
  it("keeps well-formed ids and drops the rest", () => {
    expect(tagsFrom(all)).toEqual(all);
    expect(
      tagsFrom({ ga4: "UA-1-1", gtm: "GTM-<script>", metaPixel: "abc" }),
    ).toEqual({});
    expect(tagsFrom({ ga4: " G-ABC1234 " })).toEqual({ ga4: "G-ABC1234" });
  });
});

describe("consent record", () => {
  it("reads back a valid choice and rejects anything else", () => {
    const c = consentOf(true, false, new Date(NOW));
    expect(readConsent(JSON.stringify(c), NOW)).toEqual(c);
    expect(readConsent(null, NOW)).toBeNull();
    expect(readConsent("{bad json", NOW)).toBeNull();
    expect(readConsent(JSON.stringify({ ...c, v: 2 }), NOW)).toBeNull();
    expect(
      readConsent(JSON.stringify({ ...c, analytics: "yes" }), NOW),
    ).toBeNull();
  });

  it("asks again after a year, and ignores a choice dated in the future", () => {
    const old = consentOf(true, true, new Date(NOW - 366 * 864e5));
    expect(readConsent(JSON.stringify(old), NOW)).toBeNull();
    const future = consentOf(true, true, new Date(NOW + 864e5));
    expect(readConsent(JSON.stringify(future), NOW)).toBeNull();
  });

  it("asks only when a tag exists, nobody answered and the browser did not opt out", () => {
    const yes = consentOf(true, true, new Date(NOW));
    expect(needsChoice(all, null, false)).toBe(true);
    expect(needsChoice({}, null, false)).toBe(false);
    expect(needsChoice(all, yes, false)).toBe(false);
    expect(needsChoice(all, null, true)).toBe(false);
  });

  it("loads Google on analytics consent and Meta on marketing consent", () => {
    const now = new Date(NOW);
    expect(allowedVendors(all, null, false)).toEqual({
      ga4: false,
      gtm: false,
      metaPixel: false,
    });
    expect(allowedVendors(all, consentOf(true, false, now), false)).toEqual({
      ga4: true,
      gtm: true,
      metaPixel: false,
    });
    expect(allowedVendors(all, consentOf(false, true, now), false)).toEqual({
      ga4: false,
      gtm: false,
      metaPixel: true,
    });
    // Global Privacy Control wins over a stored yes.
    expect(allowedVendors(all, consentOf(true, true, now), true)).toEqual({
      ga4: false,
      gtm: false,
      metaPixel: false,
    });
    expect(
      allowedVendors({ ga4: "G-ABC1234" }, consentOf(true, true, now), false),
    ).toEqual({ ga4: true, gtm: false, metaPixel: false });
  });

  it("maps a choice to Consent Mode signals, denied by default", () => {
    expect(consentMode(null)).toEqual({
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    expect(consentMode(consentOf(true, false, new Date(NOW)))).toMatchObject({
      analytics_storage: "granted",
      ad_storage: "denied",
    });
  });
});

describe("what a vendor may see", () => {
  it("collapses order pages and keeps others", () => {
    expect(cleanPath("/order/N-2412-0001")).toBe("/order/:number");
    expect(cleanPath("/en/order/N-2412-0001")).toBe("/en/order/:number");
    expect(cleanPath("/en/product/dark-truffle")).toBe(
      "/en/product/dark-truffle",
    );
    expect(cleanPath("/en")).toBe("/en");
  });

  it("drops every query parameter but UTM", () => {
    expect(
      cleanLocation(
        "https://nasch.com.bd",
        "/newsletter/confirm",
        "?token=secret&utm_source=mail",
      ),
    ).toBe("https://nasch.com.bd/newsletter/confirm?utm_source=mail");
    expect(cleanLocation("https://x", "/order/N-1", "?t=abc")).toBe(
      "https://x/order/:number",
    );
  });

  it("marks personal pages and token-bearing addresses private", () => {
    expect(isPrivate("/order/N-1", "")).toBe(true);
    expect(isPrivate("/en/account/orders", "")).toBe(true);
    expect(isPrivate("/track", "?number=N-1&t=abc")).toBe(true);
    expect(isPrivate("/newsletter/unsubscribe", "?token=x")).toBe(true);
    expect(isPrivate("/forgot-password", "?token=x")).toBe(true);
    expect(isPrivate("/en/product/truffle", "?utm_source=fb")).toBe(false);
    expect(
      isPrivate("/shop", "?sort=price_asc&page=2&f_flavour=dark&inStock=true"),
    ).toBe(false);
    expect(isPrivate("/search", "?q=truffle")).toBe(false);
    // Someone searching their own phone number or email.
    expect(isPrivate("/search", "?q=01712345678")).toBe(true);
    expect(isPrivate("/search", "?q=me%40example.com")).toBe(true);
  });

  it("keeps only the referring site, never its path", () => {
    expect(cleanReferrer("https://mail.example.com/inbox?id=7")).toBe(
      "https://mail.example.com/",
    );
    expect(cleanReferrer("")).toBeUndefined();
    expect(cleanReferrer("not a url")).toBeUndefined();
  });

  it("drops search terms that look like a phone number or an email", () => {
    expect(safeTerm(" dark truffle ")).toBe("dark truffle");
    expect(safeTerm("+880 1712-345678")).toBeUndefined();
    expect(safeTerm("a@b.c")).toBeUndefined();
    expect(safeTerm("box of 12")).toBe("box of 12");
    expect(safeTerm("")).toBeUndefined();
    expect(safeTerm("x".repeat(150))).toHaveLength(100);
  });
});

describe("event mapping", () => {
  it("maps to GA4 names with item ids, and never sends page views this way", () => {
    expect(gaEvent("page_view", { path: "/" })).toBeNull();
    expect(gaEvent("add_to_cart", { productId: "p1", quantity: 2 })).toEqual([
      "add_to_cart",
      { items: [{ item_id: "p1", quantity: 2 }] },
    ]);
    expect(gaEvent("view_item_list", { listName: "shop" })).toEqual([
      "view_item_list",
      { item_list_name: "shop" },
    ]);
    expect(gaEvent("search", { searchTerm: "01712345678" })).toBeNull();
    expect(gaEvent("begin_checkout", {})).toEqual([
      "begin_checkout",
      { currency: "BDT" },
    ]);
  });

  it("maps to Meta standard events, and skips what Meta has no name for", () => {
    expect(metaEvent("page_view", {})).toEqual(["PageView", {}]);
    expect(metaEvent("view_item", { productId: "p1" })).toEqual([
      "ViewContent",
      { content_ids: ["p1"], content_type: "product" },
    ]);
    expect(metaEvent("view_cart", {})).toBeNull();
    expect(metaEvent("search", { searchTerm: "me@x.com" })).toBeNull();
  });

  it("sends the purchase with the order number, value and product ids only", () => {
    const { ga, meta } = purchaseEvents(
      { orderNumber: "N-2412-0001", total: "1250.00", currency: "BDT" },
      [{ productId: "p1", quantity: 2 }],
    );
    expect(ga).toEqual([
      "purchase",
      {
        transaction_id: "N-2412-0001",
        value: 1250,
        currency: "BDT",
        items: [{ item_id: "p1", quantity: 2 }],
      },
    ]);
    expect(meta).toEqual([
      "Purchase",
      {
        value: 1250,
        currency: "BDT",
        content_ids: ["p1"],
        content_type: "product",
      },
    ]);
  });
});
