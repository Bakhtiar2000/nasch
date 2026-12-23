import { describe, expect, it } from "vitest";
import { returnLines, returnRequestSchema } from "./returns.schema";

describe("returnRequestSchema", () => {
  it("needs a customer reason", () => {
    expect(
      returnRequestSchema.safeParse({ reason: "", note: "", quantities: {} })
        .success,
    ).toBe(false);
    expect(
      returnRequestSchema.safeParse({
        reason: "DELIVERY_FAILED",
        note: "",
        quantities: {},
      }).success,
    ).toBe(false);
    expect(
      returnRequestSchema.safeParse({
        reason: "DAMAGED",
        note: " crushed box ",
        quantities: { a: 1 },
      }).success,
    ).toBe(true);
  });
});

describe("returnLines", () => {
  const v = (quantities: Record<string, number>) => ({
    reason: "DAMAGED" as const,
    note: "",
    quantities,
  });
  it("keeps only chosen lines", () => {
    expect(returnLines(v({ a: 0, b: 2 }), { a: 1, b: 3 })).toEqual([
      { orderItemId: "b", quantity: 2 },
    ]);
  });
  it("refuses nothing chosen or more than may come back", () => {
    expect(returnLines(v({ a: 0 }), { a: 1 })).toBeNull();
    expect(returnLines(v({ a: 2 }), { a: 1 })).toBeNull();
  });
});
