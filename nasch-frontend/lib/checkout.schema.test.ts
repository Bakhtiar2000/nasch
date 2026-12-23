import { describe, expect, it } from "vitest";
import {
  checkoutSchema,
  toCheckoutBody,
  type CheckoutValues,
} from "./checkout.schema";

const ok: CheckoutValues = {
  customerName: "Ayesha Rahman",
  customerPhone: "01712-345678",
  customerEmail: "",
  divisionId: "d",
  districtId: "s",
  thanaId: "t",
  line1: "House 12, Road 5",
  area: "",
  landmark: "",
  postalCode: "1212",
  couponCode: "",
  deliveryDate: "",
  notes: "",
};

describe("checkoutSchema", () => {
  it("accepts a complete form", () => {
    expect(checkoutSchema.safeParse(ok).success).toBe(true);
  });
  it.each([
    ["customerPhone", "12345", "phone"],
    ["customerName", "A", "required"],
    ["thanaId", "", "required"],
    ["postalCode", "12", "postalCode"],
    ["customerEmail", "nope", "email"],
  ])("rejects %s = %j", (field, value, message) => {
    const r = checkoutSchema.safeParse({ ...ok, [field]: value });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.message === message)).toBe(true);
  });
});

describe("toCheckoutBody", () => {
  it("sends E164 phones, leaves blanks out, and never a price", () => {
    const body = toCheckoutBody(ok);
    expect(body.customerPhone).toBe("+8801712345678");
    expect(body.address.phone).toBe("+8801712345678");
    expect(body.customerEmail).toBeUndefined();
    expect(body.address.area).toBeUndefined();
    expect(body.paymentMethod).toBe("COD");
    expect(body.deliveryDate).toBeUndefined();
    expect(
      toCheckoutBody({ ...ok, deliveryDate: "2026-12-24" }).deliveryDate,
    ).toBe("2026-12-24");
    expect(JSON.stringify(body)).not.toMatch(/total|subtotal|price/i);
  });
});
