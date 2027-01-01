import { describe, expect, it } from "vitest";
import { leavingHref, type AnchorLike, type ClickLike } from "./leave-guard";

const click: ClickLike = {
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
};
const a = (href: string, attrs: Record<string, string> = {}): AnchorLike => ({
  href,
  target: attrs.target ?? "",
  hasAttribute: (n) => n in attrs,
});
const here = {
  origin: "https://nasch.test",
  pathname: "/admin/settings",
  search: "?tab=social",
};

describe("leavingHref", () => {
  it("catches a plain click to another console page", () => {
    expect(leavingHref(click, a("https://nasch.test/admin/orders"), here)).toBe(
      "/admin/orders",
    );
    expect(
      leavingHref(
        click,
        a("https://nasch.test/admin/settings?tab=store"),
        here,
      ),
    ).toBe("/admin/settings?tab=store");
  });

  it("lets through what does not leave this tab's page", () => {
    const self = "https://nasch.test/admin/settings?tab=social#x";
    expect(leavingHref(click, a(self), here)).toBeNull();
    expect(
      leavingHref({ ...click, ctrlKey: true }, a("/admin/orders"), here),
    ).toBeNull();
    expect(
      leavingHref({ ...click, button: 1 }, a("/admin/orders"), here),
    ).toBeNull();
    expect(
      leavingHref(click, a("https://nasch.test/x", { target: "_blank" }), here),
    ).toBeNull();
    expect(
      leavingHref(click, a("https://nasch.test/x.csv", { download: "" }), here),
    ).toBeNull();
    expect(
      leavingHref(
        { ...click, defaultPrevented: true },
        a("/admin/orders"),
        here,
      ),
    ).toBeNull();
  });

  it("leaves other sites to the browser's own warning", () => {
    expect(leavingHref(click, a("https://example.com/"), here)).toBeNull();
  });
});
