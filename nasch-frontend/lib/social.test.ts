import { describe, expect, it } from "vitest";
import { socialLinks, whatsApp, whatsAppUrl } from "./social";

describe("socialLinks", () => {
  it("lists the profiles that are set, https only, in order", () => {
    expect(
      socialLinks({
        "social.youtube": "https://youtube.com/@nasch",
        "social.facebook": "https://facebook.com/nasch",
        "social.instagram": "",
        "social.tiktok": "http://tiktok.com/@nasch",
        "social.x": "javascript:alert(1)",
      }),
    ).toEqual([
      { network: "facebook", url: "https://facebook.com/nasch" },
      { network: "youtube", url: "https://youtube.com/@nasch" },
    ]);
  });

  it("is empty when nothing is set", () => {
    expect(socialLinks({})).toEqual([]);
  });
});

describe("whatsApp", () => {
  it("keeps digits only and opens with the first message", () => {
    const w = whatsApp({
      "store.whatsappNumber": "880 1700-000000",
      "store.whatsappMessage": " Hi & hello? ",
    });
    expect(w).toEqual({ number: "8801700000000", message: "Hi & hello?" });
    expect(whatsAppUrl(w!)).toBe(
      "https://wa.me/8801700000000?text=Hi%20%26%20hello%3F",
    );
  });

  it("shows no chat without a sensible number", () => {
    expect(whatsApp({ "store.whatsappNumber": "" })).toBeNull();
    expect(whatsApp({ "store.whatsappNumber": "1234" })).toBeNull();
    expect(whatsApp({})).toBeNull();
    expect(whatsAppUrl({ number: "8801700000000", message: "" })).toBe(
      "https://wa.me/8801700000000",
    );
  });
});
