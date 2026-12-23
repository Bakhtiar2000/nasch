import { describe, expect, it } from "vitest";
import {
  inquirySchema,
  toInquiryBody,
  type InquiryValues,
} from "./inquiry.schema";

const base: InquiryValues = {
  topic: "CUSTOM_CAKE",
  name: "Nadia Karim",
  phone: "01712-345678",
  email: "",
  company: "",
  message: "A cake for 40 guests, please.",
  eventDate: "",
  quantity: "",
  budget: "",
  website: "",
};

describe("inquirySchema", () => {
  it("accepts the minimum", () => {
    expect(inquirySchema.safeParse(base).success).toBe(true);
  });
  it("names each problem with a key", () => {
    const r = inquirySchema.safeParse({
      ...base,
      phone: "12345",
      message: "hi",
      budget: "12.345",
      quantity: "0",
      email: "nope",
    });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.message).sort()).toEqual([
      "budget",
      "email",
      "messageShort",
      "phone",
      "quantity",
    ]);
  });
});

describe("toInquiryBody", () => {
  it("sends the phone as stored and leaves blanks out", () => {
    expect(toInquiryBody({ ...base, quantity: "80", budget: "12000" })).toEqual(
      {
        topic: "CUSTOM_CAKE",
        name: "Nadia Karim",
        phone: "+8801712345678",
        message: "A cake for 40 guests, please.",
        quantity: 80,
        budget: "12000",
      },
    );
  });
});
