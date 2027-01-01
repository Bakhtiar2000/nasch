import { describe, expect, it } from "vitest";
import { pickTab, stepTab, tabHref } from "./tabs";

const ids = ["store", "social", "order"];

describe("pickTab", () => {
  it("opens the tab asked for, or the first", () => {
    expect(pickTab(ids, "social")).toBe("social");
    expect(pickTab(ids, "nope")).toBe("store");
    expect(pickTab(ids, null)).toBe("store");
    expect(pickTab([], "x")).toBeUndefined();
  });
});

describe("stepTab", () => {
  it("moves with the arrows, wrapping, and jumps with Home and End", () => {
    expect(stepTab(ids, "store", "ArrowRight")).toBe("social");
    expect(stepTab(ids, "order", "ArrowRight")).toBe("store");
    expect(stepTab(ids, "store", "ArrowLeft")).toBe("order");
    expect(stepTab(ids, "social", "ArrowDown")).toBe("order");
    expect(stepTab(ids, "social", "Home")).toBe("store");
    expect(stepTab(ids, "store", "End")).toBe("order");
  });
  it("ignores other keys and unknown tabs", () => {
    expect(stepTab(ids, "store", "Enter")).toBeNull();
    expect(stepTab(ids, "gone", "ArrowRight")).toBeNull();
  });
});

describe("tabHref", () => {
  const at = { pathname: "/admin/settings", search: "", hash: "" };
  it("names the tab, and drops it for the first", () => {
    expect(tabHref(at, "tab", "social", "store")).toBe(
      "/admin/settings?tab=social",
    );
    expect(
      tabHref({ ...at, search: "?tab=social" }, "tab", "store", "store"),
    ).toBe("/admin/settings");
  });
  it("keeps the rest of the address", () => {
    expect(
      tabHref(
        { ...at, search: "?from=2026-12-01&tab=x", hash: "#top" },
        "tab",
        "order",
        "store",
      ),
    ).toBe("/admin/settings?from=2026-12-01&tab=order#top");
  });
});
