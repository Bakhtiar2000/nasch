import { describe, expect, it } from "vitest";
import { EMPTY_GIFT, type CheckoutValues } from "@/lib/checkout.schema";
import {
  isExpired,
  localPhone,
  quoteBody,
  quoteOrderBody,
  quoteProblem,
} from "./quotes";

describe("quotes in the console (D-103)", () => {
  it("checks discount and validity", () => {
    expect(quoteProblem(10, 14)).toBeNull();
    expect(quoteProblem(51, 14)).toMatch(/discount/);
    expect(quoteProblem(5.5, 14)).toMatch(/discount/);
    expect(quoteProblem(0, 0)).toMatch(/valid/);
  });

  it("sends items, discount, days and a trimmed note", () => {
    const lines = [
      { variantId: "v1", label: "Box", price: "300", quantity: 50 },
    ];
    expect(quoteBody(lines, 10, 7, "  Wrapped  ")).toEqual({
      lines: [{ variantId: "v1", quantity: 50 }],
      discountPercent: 10,
      validDays: 7,
      note: "Wrapped",
    });
    expect(quoteBody(lines, 0, 14, " ")).not.toHaveProperty("note");
  });

  it("orders a quote without items or coupon", () => {
    const v = {
      customerName: "Acme Ltd",
      customerPhone: "01711000000",
      customerEmail: "",
      divisionId: "d",
      districtId: "di",
      thanaId: "t",
      line1: "Level 4",
      area: "",
      landmark: "",
      postalCode: "",
      couponCode: "SAVE",
      deliveryDate: "",
      notes: "",
      ...EMPTY_GIFT,
    } as CheckoutValues;
    const body = quoteOrderBody(v, "PHONE");
    expect(body).not.toHaveProperty("lines");
    expect(body).not.toHaveProperty("couponCode");
    expect(body).toMatchObject({ channel: "PHONE", customerName: "Acme Ltd" });
  });

  it("reads phones and expiry", () => {
    expect(localPhone("+8801711000000")).toBe("01711000000");
    const now = Date.parse("2026-12-29T20:00:00Z"); // 30 Dec in Dhaka
    expect(isExpired({ validUntil: "2026-12-29" }, now)).toBe(true);
    expect(isExpired({ validUntil: "2026-12-30" }, now)).toBe(false);
  });
});
