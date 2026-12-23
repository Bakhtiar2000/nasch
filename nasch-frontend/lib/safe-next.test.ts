import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/admin/orders?x=1")).toBe("/admin/orders?x=1");
    expect(safeNext("/account#orders")).toBe("/account#orders");
    // Encoded slashes stay a path on this site.
    expect(safeNext("/%2F%2Fevil.com")).toBe("/%2F%2Fevil.com");
  });
  it.each([
    "//evil.com",
    "https://evil.com",
    "/\\evil.com",
    "javascript:alert(1)",
    // The browser drops tabs and line breaks before it navigates.
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r\n/evil.com",
    "/\u0000x",
    "",
    null,
    undefined,
  ])("refuses %s", (v) => expect(safeNext(v as string, "/home")).toBe("/home"));
});
