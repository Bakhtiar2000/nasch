import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps same-site paths", () =>
    expect(safeNext("/admin/orders?x=1")).toBe("/admin/orders?x=1"));
  it.each([
    "//evil.com",
    "https://evil.com",
    "/\\evil.com",
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("refuses %s", (v) => expect(safeNext(v as string, "/home")).toBe("/home"));
});
