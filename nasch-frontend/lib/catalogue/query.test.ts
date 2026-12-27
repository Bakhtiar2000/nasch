import { describe, expect, it } from "vitest";
import {
  activeFilterCount,
  pageList,
  parseSearchParams,
  toApiQuery,
  toggleFilter,
  toUrlQuery,
} from "./query";

describe("parseSearchParams", () => {
  it("reads filters, sort, paging and refuses junk", () => {
    const p = parseSearchParams({
      f_weight: "80g,200g",
      f_Bad: "x",
      sort: "price_asc",
      page: "3",
      priceMin: "100",
      priceMax: "abc",
      q: "  dark  ",
    });
    expect(p.filters).toEqual({ weight: ["80g", "200g"] });
    expect(p).toMatchObject({
      sort: "price_asc",
      page: 3,
      priceMin: "100",
      priceMax: undefined,
      q: "dark",
    });
  });
  it("ignores an unknown sort and a hostile page", () => {
    expect(parseSearchParams({ sort: "DROP", page: "-4" })).toMatchObject({
      sort: undefined,
      page: 1,
    });
    expect(parseSearchParams({ page: "99999999" }).page).toBe(1);
  });
  it("drops filter values that are not simple codes", () => {
    expect(
      parseSearchParams({ f_flavour: "dark,<script>,milk" }).filters.flavour,
    ).toEqual(["dark", "milk"]);
  });
});

describe("query building", () => {
  const p = parseSearchParams({
    f_weight: "80g",
    sort: "newest",
    page: "2",
    inStock: "true",
  });
  it("builds the API query with the page's own scope", () => {
    const q = new URLSearchParams(
      toApiQuery(p, { category: "chocolates" }, 12),
    );
    expect(q.get("category")).toBe("chocolates");
    expect(q.get("f_weight")).toBe("80g");
    expect(q.get("pageSize")).toBe("12");
    expect(q.get("inStock")).toBe("true");
  });
  it("carries a known shop label and drops an unknown one", () => {
    const b = parseSearchParams({ badge: "BEST_SELLER" });
    expect(b.badge).toBe("BEST_SELLER");
    expect(new URLSearchParams(toApiQuery(b)).get("badge")).toBe("BEST_SELLER");
    expect(toUrlQuery(b)).toBe("?badge=BEST_SELLER");
    expect(parseSearchParams({ badge: "CHEAP" }).badge).toBeUndefined();
  });
  it("builds a clean URL query, omitting defaults", () => {
    expect(toUrlQuery(parseSearchParams({}))).toBe("");
    expect(toUrlQuery(p)).toContain("page=2");
  });
  it("toggles a filter and resets paging", () => {
    const on = toggleFilter(p, "weight", "200g");
    expect(on.filters.weight).toEqual(["80g", "200g"]);
    expect(on.page).toBe(1);
    const off = toggleFilter(toggleFilter(p, "weight", "80g"), "weight", "80g");
    expect(off.filters.weight).toEqual(["80g"]);
    expect(toggleFilter(p, "weight", "80g").filters.weight).toBeUndefined();
  });
  it("counts active filters", () => expect(activeFilterCount(p)).toBe(2));
});

describe("paging", () => {
  it("asks the API for 20 products a page by default", () => {
    const q = new URLSearchParams(toApiQuery(parseSearchParams({})));
    expect(q.get("pageSize")).toBe("20");
  });
  it("shows the ends and the pages around the current one", () => {
    expect(pageList(1, 1)).toEqual([1]);
    expect(pageList(1, 4)).toEqual([1, 2, 3, 4]);
    expect(pageList(6, 12)).toEqual([1, null, 4, 5, 6, 7, 8, null, 12]);
    // A gap of one page shows the page, not an ellipsis.
    expect(pageList(4, 9)).toEqual([1, 2, 3, 4, 5, 6, null, 9]);
    expect(pageList(12, 12)).toEqual([1, null, 10, 11, 12]);
  });
});
