import { expect, test } from "@playwright/test";
import { addToBasket, COUPON, newPhone, placeOrder, PRODUCT } from "./helpers";

// Scenario numbers follow the brief's "critical scenarios" list (M-99).

test("1 · a guest browses the shop, filters it and opens a product", async ({
  page,
}) => {
  await page.goto("/shop");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(
    "All products",
  );
  // Filters are dropdowns along the top of the listing.
  await main.locator("summary", { hasText: "Flavour" }).click();
  await main
    .locator("details[open]")
    .getByRole("link", { name: "Dark chocolate" })
    .click();
  await expect(page).toHaveURL(/f_flavour=dark/);
  await expect(
    page.getByRole("main").getByRole("link", { name: PRODUCT.name }).first(),
  ).toBeVisible();

  await page.goto(`/product/${PRODUCT.slug}`);
  const product = page.getByRole("main");
  await expect(product.getByRole("heading", { level: 1 })).toHaveText(
    PRODUCT.name,
  );
  await expect(product.getByText("৳280")).toBeVisible();
  // Choosing another size changes the price shown.
  await product.getByRole("radio", { name: "100 g" }).check();
  await expect(product.getByText("৳480")).toBeVisible();
  // One category at launch: the breadcrumb leads back to the whole shop, and
  // an old category address shows the shop too.
  await product
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "All products" })
    .click();
  await expect(page).toHaveURL(/\/shop$/);
  await page.goto("/category/chocolates");
  await expect(page).toHaveURL(/\/shop$/);
});

test("2 · a guest searches from the header", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("banner").getByRole("searchbox", {
    name: "Search",
  });
  await box.fill("hazelnut");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=hazelnut/);
  const results = page.getByRole("main");
  await expect(
    results.getByRole("link", { name: "Milk Hazelnut Bar" }).first(),
  ).toBeVisible();
  await expect(
    results.getByRole("link", { name: "Velvet Dark 70%" }),
  ).toHaveCount(0);
});

test("3 · 4 · basket: add, change quantity, remove", async ({ page }) => {
  await addToBasket(page, PRODUCT.slug, { option: "50 g" });
  await page.goto("/cart");
  const main = page.getByRole("main");
  await expect(main.getByText(/Subtotal\s*৳280/)).toBeVisible();

  await main.getByLabel("Quantity").selectOption("3");
  await expect(main.getByText(/Subtotal\s*৳840/)).toBeVisible();
  // The basket lives on the server: a reload shows the same.
  await page.reload();
  await expect(
    page.getByRole("main").getByText(/Subtotal\s*৳840/),
  ).toBeVisible();

  await page.getByRole("main").getByRole("button", { name: "Remove" }).click();
  await expect(
    page.getByRole("main").getByText(/basket is empty/i),
  ).toBeVisible();
});

test("5 · 6 · 7 · 9 · 11 · a guest pays cash on delivery with a coupon, then tracks the order", async ({
  page,
  browser,
}) => {
  const phone = newPhone();
  await addToBasket(page, PRODUCT.slug, { option: "50 g", quantity: 2 });

  await page.goto("/checkout");
  const summary = page
    .getByRole("main")
    .getByRole("complementary", { name: "Order summary" });
  await expect(summary.getByText("৳560").last()).toBeVisible();
  // Delivery is priced from the area, so nothing is charged before one is chosen.
  await expect(
    summary.getByText("Choose your area to see the delivery charge."),
  ).toBeVisible();
  await expect(
    summary.getByRole("button", { name: "Place order" }),
  ).toBeDisabled();

  const number = await placeOrder(page, {
    name: "Guest Shopper",
    phone,
    coupon: COUPON,
  });

  // 9: confirmation, with the coupon's 10 % off (56) in the total.
  const confirmation = page.getByRole("main");
  await expect(confirmation.getByText("Your order is placed")).toBeVisible();
  await expect(confirmation.getByText(number)).toBeVisible();
  await expect(confirmation.getByText("৳624")).toBeVisible();

  // The basket is empty once the order exists.
  await page.goto("/cart");
  await expect(
    page.getByRole("main").getByText(/basket is empty/i),
  ).toBeVisible();

  // 11: later, from another browser: tracking needs the number AND the phone
  // it was placed with.
  const later = await (await browser.newContext()).newPage();
  await later.goto("/track");
  let track = later.getByRole("main");
  await track.getByLabel("Order number").fill(number);
  await track.getByLabel("Mobile number").fill(newPhone());
  await track.getByRole("button", { name: "Find order" }).click();
  await expect(track.getByRole("alert")).toBeVisible();
  await expect(track.getByText("৳624")).toHaveCount(0);

  await later.reload();
  track = later.getByRole("main");
  await track.getByLabel("Order number").fill(number);
  await track.getByLabel("Mobile number").fill(phone);
  await track.getByRole("button", { name: "Find order" }).click();
  await expect(track.getByRole("heading", { level: 1 })).toHaveText(
    "Track your order",
  );
  await expect(track.getByText("Received")).toBeVisible();
  await expect(track.getByText("৳624")).toBeVisible();
  await later.context().close();
});
