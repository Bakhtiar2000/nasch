import { expect, test, type Page } from "@playwright/test";
import { OWNER, signIn } from "./helpers";

/** Header and footer menus from the console (M-45, D-58). */
test("staff add header and footer links; shoppers see them", async ({
  page,
  browser,
}) => {
  await signIn(page, OWNER.email, OWNER.password);
  await page.goto("/admin/menus");
  const main = page.getByRole("main");
  const header = main.getByRole("region", { name: "Header" });
  const footer = main.getByRole("region", { name: "Footer" });

  const fill = async (
    region: ReturnType<Page["getByRole"]>,
    title: string,
    n: number,
    label: string,
    href: string,
  ) => {
    await region
      .getByRole("button", { name: `Add a ${title.toLowerCase()} link` })
      .click();
    const row = `${title} link ${n}`;
    await region.getByLabel(`${row}: label`).fill(label);
    await region.getByLabel(`${row}: address`).fill(href);
  };

  // A bad address is caught before saving, naming the row.
  // An old language prefix is dropped (D-72).
  await fill(header, "Header", 1, "New in", "/en/shop?sort=newest");
  await fill(header, "Header", 2, "Chat", "javascript:alert(1)");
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
  await expect(
    page.getByRole("status").filter({ hasText: "Header menu saved" }),
  ).toBeVisible();
  // The API stored the path without the language prefix the editor typed.
  await expect(header.getByLabel("Header link 2: address")).toHaveValue(
    "/shop?sort=newest",
  );

  await fill(footer, "Footer", 1, "Track an order", "/track");
  await footer.getByRole("button", { name: "Save footer menu" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Footer menu saved" }),
  ).toBeVisible();

  try {
    const shopper = await (await browser.newContext()).newPage();
    // The console change refreshes the storefront cache (D-55); allow for the
    // short batching delay.
    await expect(async () => {
      await shopper.goto("/");
      const nav = shopper.getByRole("navigation", {
        name: "Main",
        exact: true,
      });
      await expect(nav.getByRole("link", { name: "New in" })).toHaveAttribute(
        "href",
        "/shop?sort=newest",
        { timeout: 1000 },
      );
    }).toPass({ timeout: 15_000 });
    const nav = shopper.getByRole("navigation", { name: "Main", exact: true });
    // Staff links come last, in the saved order.
    const labels = await nav.getByRole("link").allTextContents();
    expect(labels.slice(-2)).toEqual(["Chat", "New in"]);
    await expect(nav.getByRole("link", { name: "Chat" })).toHaveAttribute(
      "href",
      "https://wa.me/8801700000000",
    );
    await expect(
      shopper
        .getByRole("navigation", { name: "About Nasch Chocolate" })
        .getByRole("link", { name: "Track an order" }),
    ).toHaveAttribute("href", "/track");

    await nav.getByRole("link", { name: "New in" }).click();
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
