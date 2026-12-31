import { describe, expect, it } from "vitest";
import { EMPTY_GIFT } from "@/lib/checkout.schema";
import { addLine, linesProblem, staffOrderBody } from "./staff-order";

const line = (variantId: string, quantity = 1) => ({
  variantId,
  label: "Velvet Dark · 80 g",
  price: "450",
  quantity,
});

describe("staff order entry (D-97)", () => {
  it("adds a repeated item to its line, capped", () => {
    const one = addLine([], line("a"));
    expect(addLine(one, line("a", 2))).toEqual([line("a", 3)]);
    expect(addLine(one, line("b"))).toHaveLength(2);
    expect(addLine([line("a", 998)], line("a", 5))[0].quantity).toBe(999);
  });

  it("explains what is wrong with the items", () => {
    expect(linesProblem([])).toMatch(/at least one/);
    expect(linesProblem([line("a", 0)])).toMatch(/between 1 and 999/);
    expect(linesProblem([line("a", 2)])).toBeNull();
  });

  it("builds the checkout body with the channel and bare lines", () => {
    const body = staffOrderBody(
      {
        customerName: " Mitu Akter ",
        customerPhone: "01788123459",
        customerEmail: "",
        divisionId: "d",
        districtId: "x",
        thanaId: "t",
        line1: "House 9, Road 2",
        area: "",
        landmark: "",
        postalCode: "",
        couponCode: "",
        deliveryDate: "",
        notes: "Call before coming",
        ...EMPTY_GIFT,
      },
      "MESSENGER",
      [line("a", 2)],
    );
    expect(body).toMatchObject({
      customerName: "Mitu Akter",
      customerPhone: "+8801788123459",
      channel: "MESSENGER",
      paymentMethod: "COD",
      notes: "Call before coming",
      lines: [{ variantId: "a", quantity: 2 }],
    });
    expect(body.customerEmail).toBeUndefined();
  });
});
