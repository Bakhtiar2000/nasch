import { describe, expect, it } from "vitest";
import { methodLabel } from "./payment-labels";

describe("methodLabel", () => {
  it("names methods the way people write them", () => {
    expect(methodLabel("COD")).toBe("Cash on delivery");
    expect(methodLabel("BKASH")).toBe("bKash");
    expect(methodLabel("BANK_TRANSFER")).toBe("Bank transfer");
  });

  it("still reads an unknown one", () => {
    expect(methodLabel("NEW_WALLET")).toBe("New wallet");
  });
});
