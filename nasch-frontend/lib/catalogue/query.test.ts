import { describe, expect, it } from "vitest";
import {
  activeFilterCount,
  pageList,
  parseSearchParams,
  toApiQuery,
  toggleFilter,
  toUrlQuery,
  filterKey,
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

describe("free-from filters (D-102)", () => {
  it("reads x_ as a free-from filter and writes it back", () => {
    const p = parseSearchParams({
      x_allergens: "nuts,milk",
      f_dietary: "vegan",
    });
    expect(p.filters).toEqual({
      "!allergens": ["nuts", "milk"],
      dietary: ["vegan"],
    });
    const api = new URLSearchParams(toApiQuery(p));
    expect(api.get("x_allergens")).toBe("nuts,milk");
    expect(api.get("f_dietary")).toBe("vegan");
    expect(toUrlQuery(p)).toContain("x_allergens=nuts%2Cmilk");
  });
  it("keys a facet by its mode", () => {
    expect(filterKey({ key: "allergens", mode: "exclude" })).toBe("!allergens");
    expect(filterKey({ key: "dietary", mode: "include" })).toBe("dietary");
    expect(filterKey({ key: "flavour" })).toBe("flavour");
  });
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
