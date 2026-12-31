import { describe, expect, it } from "vitest";
import {
  EMPTY_GIFT,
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
  ...EMPTY_GIFT,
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

describe("gift (D-99)", () => {
  const gift = {
    ...ok,
    isGift: true,
    recipientName: "Nusrat",
    recipientPhone: "01811-223344",
    giftMessage: "Happy birthday!\nLove, Ayesha",
    giftFrom: "",
  };
  it("needs the recipient's name and number", () => {
    expect(checkoutSchema.safeParse(gift).success).toBe(true);
    const r = checkoutSchema.safeParse({ ...gift, recipientPhone: "123" });
    expect(r.error?.issues[0]).toMatchObject({
      path: ["recipientPhone"],
      message: "phone",
    });
    expect(
      checkoutSchema.safeParse({ ...gift, giftMessage: "x".repeat(301) })
        .success,
    ).toBe(false);
    // Not a gift: the recipient fields are ignored.
    expect(
      checkoutSchema.safeParse({ ...ok, recipientPhone: "123" }).success,
    ).toBe(true);
  });
  it("delivers to the recipient and keeps the customer as the contact", () => {
    const body = toCheckoutBody(gift);
    expect(body.customerPhone).toBe("+8801712345678");
    expect(body.address).toMatchObject({
      recipientName: "Nusrat",
      phone: "+8801811223344",
    });
    expect(body.gift).toEqual({
      message: "Happy birthday!\nLove, Ayesha",
      from: undefined,
    });
    expect(toCheckoutBody(ok).gift).toBeUndefined();
  });
});
