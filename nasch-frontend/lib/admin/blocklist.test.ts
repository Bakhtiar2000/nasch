import { describe, expect, it } from "vitest";
import { blockFromOrderSchema, blockPhoneSchema, kindLabel } from "./blocklist";

describe("blocklist forms (D-92)", () => {
  it("needs something to block and a reason", () => {
    expect(
      blockFromOrderSchema.safeParse({ kinds: [], reason: "Refused twice" })
        .error?.issues[0].message,
    ).toBe("Choose what to block");
    expect(
      blockFromOrderSchema.safeParse({ kinds: ["PHONE"], reason: "x" }).error
        ?.issues[0].message,
    ).toMatch(/Say why/);
  });

  it("normalises a reported phone", () => {
    expect(
      blockPhoneSchema.parse({ phone: "+880 1712-345678", reason: "Prank" }),
    ).toEqual({ phone: "01712345678", reason: "Prank" });
    expect(
      blockPhoneSchema.safeParse({ phone: "12345", reason: "Prank" }).success,
    ).toBe(false);
  });

  it("names kinds", () => {
    expect(kindLabel("DEVICE")).toBe("Browser it was ordered from");
  });
});
