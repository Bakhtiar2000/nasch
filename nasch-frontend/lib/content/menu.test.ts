import { describe, expect, it } from "vitest";
import { isExternal } from "./menu";

describe("menu links (D-58)", () => {
  it("treats only https addresses as leaving the site", () => {
    expect(isExternal("https://example.com")).toBe(true);
    expect(isExternal("https://wa.me/8801700000000")).toBe(true);
    expect(isExternal("/https-guide")).toBe(false);
    expect(isExternal("/shop")).toBe(false);
  });
});
