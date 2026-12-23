import { describe, expect, it } from "vitest";
import { SEGMENTS, SEGMENT_INFO, customerParams, tagSchema } from "./customers";

describe("customerParams", () => {
  it("leaves out empty and default filters", () => {
    expect(
      customerParams({ page: 1, q: " ", segment: "", sort: "joined" }),
    ).toEqual({});
  });

  it("passes the combined filter", () => {
    expect(
      customerParams({
        page: 3,
        q: " nadia ",
        segment: "at_risk",
        tagId: "t1",
        sort: "spent",
      }),
    ).toEqual({
      pageNumber: 3,
      q: "nadia",
      segment: "at_risk",
      tagId: "t1",
      sort: "spent",
    });
  });

  it("waits for two characters before searching", () => {
    expect(customerParams({ q: "n" })).toEqual({});
  });
});

describe("tagSchema", () => {
  it("tidies the name", () => {
    expect(tagSchema.parse({ name: "  Corporate   client " }).name).toBe(
      "Corporate client",
    );
  });

  it("refuses blank and long names", () => {
    expect(tagSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(tagSchema.safeParse({ name: "x".repeat(41) }).success).toBe(false);
  });
});

it("describes every segment", () => {
  for (const s of SEGMENTS) expect(SEGMENT_INFO[s].label).toBeTruthy();
});
