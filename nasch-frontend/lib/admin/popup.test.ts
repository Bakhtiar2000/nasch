import { describe, expect, it } from "vitest";
import { docFromText } from "@/lib/rich-text";
import {
  popupBodyProblem,
  popupSchema,
  popupValues,
  toPopupBody,
  type PopupValues,
} from "./popup";

const base: PopupValues = {
  ...popupValues(null),
  name: "Eid welcome",
  title: "A sweet welcome",
};
const ok = (v: Partial<PopupValues>) =>
  popupSchema.safeParse({ ...base, ...v }).success;

describe("welcome pop-up form", () => {
  it("starts as a safe default: home page, after 5 s, once, switched off", () => {
    expect(popupValues(null)).toMatchObject({
      pages: "HOME",
      trigger: "DELAY",
      triggerValue: 5,
      frequency: "ONCE",
      isActive: false,
    });
    expect(ok({})).toBe(true);
  });

  it("keeps each trigger's value in its range", () => {
    expect(ok({ trigger: "DELAY", triggerValue: 121 })).toBe(false);
    expect(ok({ trigger: "SCROLL", triggerValue: 2 })).toBe(false);
    expect(ok({ trigger: "SCROLL", triggerValue: 50 })).toBe(true);
    // Exit intent has no value; whatever the field holds is not sent.
    const v = popupSchema.parse({
      ...base,
      trigger: "EXIT",
      triggerValue: 999,
    });
    expect(toPopupBody(v, []).triggerValue).toBe(0);
  });

  it("asks for an address with a button, and alt text with a picture", () => {
    expect(ok({ ctaLabel: "Shop now" })).toBe(false);
    expect(ok({ ctaLabel: "Shop now", ctaHref: "/shop" })).toBe(true);
    expect(ok({ ctaHref: "javascript:alert(1)" })).toBe(false);
    expect(ok({ imageUrl: "https://media.example/p.webp" })).toBe(false);
    expect(
      ok({ imageUrl: "https://media.example/p.webp", imageAlt: "A gift box" }),
    ).toBe(true);
  });

  it("writes a coupon code in capitals and checks its shape", () => {
    const v = popupSchema.parse({ ...base, couponCode: " welcome10 " });
    expect(v.couponCode).toBe("WELCOME10");
    expect(ok({ couponCode: "10% OFF" })).toBe(false);
  });

  it("reads times as Dhaka time; the end comes after the start", () => {
    const v = popupSchema.parse({ ...base, startsAt: "2026-12-28T09:00" });
    expect(toPopupBody(v, []).startsAt).toBe("2026-12-28T03:00:00.000Z");
    expect(
      ok({ startsAt: "2026-12-28T09:00", endsAt: "2026-12-28T08:00" }),
    ).toBe(false);
  });

  it("keeps the message short", () => {
    expect(popupBodyProblem(docFromText("Hello"))).toBeNull();
    expect(popupBodyProblem(docFromText("x".repeat(2001)))).not.toBeNull();
  });
});
