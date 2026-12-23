import { expect, test } from "@playwright/test";
import { OWNER } from "./helpers";

/** The storefront's share of the release threat checklist (SECURITY.md §8). */
test("pages carry the security headers", async ({ request }) => {
  for (const path of ["/", "/en/shop", "/en/login"]) {
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("object-src 'none'");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"]).toBeUndefined();
  }
});

test("signing in never follows a return address off the site", async ({
  page,
}) => {
  // A tab or line break is dropped by the browser's URL parser, which would
  // turn "/\t/evil.example" into "//evil.example".
  for (const next of [
    "%09/evil.example",
    "//evil.example",
    "https://evil.example",
  ]) {
    await page.context().clearCookies();
    await page.goto(`/login?next=/${next}`);
    const main = page.getByRole("main");
    // Bengali, the default: its paths get no language prefix, so the return
    // address is followed as given.
    await main.getByLabel("মোবাইল নম্বর বা ইমেইল").fill(OWNER.email);
    await main.getByLabel("পাসওয়ার্ড").fill(OWNER.password);
    await main.getByRole("button", { name: "সাইন ইন" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/login"));
    expect(new URL(page.url()).host).toBe("localhost:3000");
  }
});
