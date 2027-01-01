import { describe as group, expect, it } from "vitest";
import type { TimelineEvent } from "@/lib/store/report-api";
import { describe, duration, percent, sourceOf, visits } from "./visitors";

const ev = (over: Partial<TimelineEvent>): TimelineEvent => ({
  name: "page_view",
  at: "2027-01-01T10:00:00Z",
  path: null,
  product: null,
  quantity: null,
  searchTerm: null,
  listName: null,
  scrollPercent: null,
  engagedSeconds: null,
  orderNumber: null,
  value: null,
  source: null,
  medium: null,
  campaign: null,
  visit: "aaaa1111",
  ...over,
});

group("visitor wording (D-114)", () => {
  it("rounds time on screen to what matters", () => {
    expect(duration(42)).toBe("42 s");
    expect(duration(150)).toBe("3 min");
    expect(duration(3900)).toBe("1 h 5 min");
    expect(duration(7200)).toBe("2 h");
  });

  it("says what each event was, in plain words", () => {
    const truffle = { id: "p1", name: "Dark Truffle" };
    expect(describe(ev({ path: "/shop" }))).toBe("Opened /shop");
    expect(describe(ev({ name: "view_item", product: truffle }))).toBe(
      "Looked at Dark Truffle",
    );
    expect(
      describe(ev({ name: "add_to_cart", product: truffle, quantity: 2 })),
    ).toBe("Added 2 × Dark Truffle to the basket");
    expect(
      describe(ev({ name: "add_to_cart", product: truffle, quantity: 1 })),
    ).toBe("Added Dark Truffle to the basket");
    expect(
      describe(
        ev({ name: "purchase", orderNumber: "NSC-1001", value: "1200" }),
      ),
    ).toBe("Placed order NSC-1001 (৳1,200)");
    expect(
      describe(ev({ name: "scroll", scrollPercent: 75, product: truffle })),
    ).toBe("Scrolled 75% down Dark Truffle");
    expect(
      describe(
        ev({ name: "user_engagement", engagedSeconds: 48, path: "/about" }),
      ),
    ).toBe("Spent 48 s on /about");
    expect(describe(ev({ name: "search", searchTerm: "eid box" }))).toBe(
      "Searched for “eid box”",
    );
    expect(
      describe(ev({ name: "view_item", product: { id: "x", name: null } })),
    ).toBe("Looked at a product no longer listed");
  });

  it("shows a source only when there is one", () => {
    expect(sourceOf({ source: null })).toBeNull();
    expect(
      sourceOf({ source: "facebook", medium: "cpc", campaign: "eid" }),
    ).toBe("facebook / cpc · eid");
    expect(percent(null)).toBe("—");
    expect(percent(33.3)).toBe("33.3%");
  });

  it("splits a timeline into visits, keeping order", () => {
    const t = [
      ev({ visit: "b", path: "/3" }),
      ev({ visit: "b", path: "/2" }),
      ev({ visit: "a", path: "/1" }),
    ];
    expect(
      visits(t).map((v) => [v.visit, v.events.map((e) => e.path)]),
    ).toEqual([
      ["b", ["/3", "/2"]],
      ["a", ["/1"]],
    ]);
  });
});
