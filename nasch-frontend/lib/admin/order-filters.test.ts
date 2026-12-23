import { describe, expect, it } from "vitest";
import {
  cleanFilter,
  filterQuery,
  isEmptyFilter,
  moreCount,
  moreFiltersSchema,
  sameFilter,
} from "./order-filters";

const blank = {
  paymentStatus: "",
  paymentMethod: "",
  districtId: "",
  from: "",
  to: "",
  minTotal: "",
  maxTotal: "",
};

describe("order filters (D-59)", () => {
  it("drops empty values and a false hold", () => {
    expect(
      cleanFilter({
        status: "",
        held: false,
        searchTerm: " NSC ",
        minTotal: "500",
      }),
    ).toEqual({ searchTerm: "NSC", minTotal: "500" });
    expect(isEmptyFilter({ held: false, status: "" })).toBe(true);
    expect(
      sameFilter({ status: "PENDING", held: false }, { status: "PENDING" }),
    ).toBe(true);
    expect(sameFilter({ status: "PENDING" }, { status: "CONFIRMED" })).toBe(
      false,
    );
  });

  it("builds the list's query", () => {
    expect(
      filterQuery({ held: true, from: "2026-12-01", searchTerm: "" }, 2),
    ).toBe("pageNumber=2&pageSize=20&from=2026-12-01&held=true");
  });

  it("checks ranges and amounts in the form", () => {
    expect(moreFiltersSchema.safeParse(blank).success).toBe(true);
    const bad = (over: object) => {
      const r = moreFiltersSchema.safeParse({ ...blank, ...over });
      return r.success ? null : r.error.issues[0].message;
    };
    expect(bad({ from: "2026-12-10", to: "2026-12-01" })).toMatch(
      /not be before/,
    );
    expect(bad({ minTotal: "5,00" })).toMatch(/taka/);
    expect(bad({ minTotal: "1000", maxTotal: "999.99" })).toMatch(
      /not be below/,
    );
    expect(bad({ minTotal: "0.5", maxTotal: "0.50" })).toBeNull();
  });

  it("counts the extra filters set", () => {
    expect(
      moreCount({ status: "PENDING", from: "2026-12-01", minTotal: "1" }),
    ).toBe(2);
  });
});
