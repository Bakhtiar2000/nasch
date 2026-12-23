import { expect, test, type Page } from "@playwright/test";
import { OWNER, signIn } from "./helpers";

/** Header and footer menus from the console (M-45, D-58). */
test("staff add header and footer links; shoppers see them in their language", async ({
  page,
  browser,
}) => {
  await signIn(page, OWNER.email, OWNER.password);
  await page.goto("/en/admin/menus");
  const main = page.getByRole("main");
  const header = main.getByRole("region", { name: "Header" });
  const footer = main.getByRole("region", { name: "Footer" });

  const fill = async (
    region: ReturnType<Page["getByRole"]>,
    title: string,
    n: number,
    bn: string,
    en: string,
    href: string,
  ) => {
    await region
      .getByRole("button", { name: `Add a ${title.toLowerCase()} link` })
      .click();
    const row = `${title} link ${n}`;
    await region.getByLabel(`${row}: Bengali label`).fill(bn);
    await region.getByLabel(`${row}: English label`).fill(en);
    await region.getByLabel(`${row}: address`).fill(href);
  };

  // A bad address is caught before saving, naming the row.
  await fill(header, "Header", 1, "নতুন", "New in", "/en/shop?sort=newest");
  await fill(header, "Header", 2, "চ্যাট", "Chat", "javascript:alert(1)");
  await header.getByRole("button", { name: "Save header menu" }).click();
  await expect(header.getByRole("alert")).toHaveText(
    "Link 2: Use a path like /shop or an https:// address",
  );
  await header
    .getByLabel("Header link 2: address")
    .fill("https://wa.me/8801700000000");
  // Chat first.
  await header.getByRole("button", { name: "Move Header link 2 up" }).click();
  await header.getByRole("button", { name: "Save header menu" }).click();
  await expect(header.getByRole("status")).toHaveText("Header menu saved");
  // The API stored the path without the language the editor typed.
  await expect(header.getByLabel("Header link 2: address")).toHaveValue(
    "/shop?sort=newest",
  );

  await fill(footer, "Footer", 1, "অর্ডার খুঁজুন", "Track an order", "/track");
  await footer.getByRole("button", { name: "Save footer menu" }).click();
  await expect(footer.getByRole("status")).toHaveText("Footer menu saved");

  try {
    const shopper = await (await browser.newContext()).newPage();
    // The console change refreshes the storefront cache (D-55); allow for the
    // short batching delay.
    await expect(async () => {
      await shopper.goto("/en");
      const nav = shopper.getByRole("navigation", { name: "Shop by category" });
      await expect(nav.getByRole("link", { name: "New in" })).toHaveAttribute(
        "href",
        "/en/shop?sort=newest",
        { timeout: 1000 },
      );
    }).toPass({ timeout: 15_000 });
    const nav = shopper.getByRole("navigation", { name: "Shop by category" });
    // Staff links follow the categories, in the saved order.
    const labels = await nav.getByRole("link").allTextContents();
    expect(labels.slice(-2)).toEqual(["Chat", "New in"]);
    await expect(nav.getByRole("link", { name: "Chat" })).toHaveAttribute(
      "href",
      "https://wa.me/8801700000000",
    );
    await expect(
      shopper
        .getByRole("navigation", { name: "About NASCH" })
        .getByRole("link", { name: "Track an order" }),
    ).toHaveAttribute("href", "/en/track");

    // Bengali readers get the Bengali labels and unprefixed paths.
    await shopper.goto("/");
    await expect(
      shopper
        .getByRole("navigation", { name: "বিভাগ অনুযায়ী কিনুন" })
        .getByRole("link", { name: "নতুন" }),
    ).toHaveAttribute("href", "/shop?sort=newest");

    await shopper.getByRole("link", { name: "নতুন" }).click();
    await shopper.waitForURL(/\/shop\?sort=newest$/);
  } finally {
    // Leave the menus as they were for the other tests.
    for (const [region, title] of [
      [header, "Header"],
      [footer, "Footer"],
    ] as const) {
      while (
        (await region.getByRole("button", { name: /^Remove / }).count()) > 0
      )
        await region
          .getByRole("button", { name: /^Remove / })
          .first()
          .click();
      await region
        .getByRole("button", { name: `Save ${title.toLowerCase()} menu` })
        .click();
      await expect(region.getByText("No links yet.")).toBeVisible();
    }
  }
});
