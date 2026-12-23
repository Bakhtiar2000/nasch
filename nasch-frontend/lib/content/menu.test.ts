import { describe, expect, it } from "vitest";
import { isExternal, menuHref } from "./menu";

describe("menu links (D-58)", () => {
  it("adds the reader's language to our own paths only", () => {
    expect(menuHref("bn", "/collection/eid")).toBe("/collection/eid");
    expect(menuHref("en", "/collection/eid")).toBe("/en/collection/eid");
    expect(menuHref("en", "/shop?sort=newest")).toBe("/en/shop?sort=newest");
    expect(menuHref("en", "/")).toBe("/en");
    expect(menuHref("en", "https://wa.me/8801700000000")).toBe(
      "https://wa.me/8801700000000",
    );
  });

  it("treats only https addresses as leaving the site", () => {
    expect(isExternal("https://example.com")).toBe(true);
    expect(isExternal("/https-guide")).toBe(false);
    expect(isExternal("/shop")).toBe(false);
  });
});
