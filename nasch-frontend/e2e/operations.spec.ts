import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  addToBasket,
  mailsTo,
  moveOrder,
  newPhone,
  openAdminOrder,
  OWNER,
  placeOrder,
  register,
  signIn,
} from "./helpers";

/**
 * One customer's order from basket to return, with the console in a second
 * browser: scenarios 10, 12, 13, 16, 17, 18 and 19 of the brief (M-99).
 * Serial: each step starts where the previous one left the order.
 */
test.describe.configure({ mode: "serial" });

// Long shelf life, so a returned packet may go back on sale (perishables never do).
const ITEM = {
  slug: "velvet-dark-70",
  name: "Velvet Dark 70%",
  option: "100 g",
  sku: "VELVETDA-100g",
};
const customer = {
  name: "Nusrat Customer",
  phone: newPhone(),
  email: `customer-${Date.now()}@ui.nasch.local`,
  password: "Customer-Pass-1!",
};
let number = "";
// Unique per run, so a reused local database with an earlier run's review still works.
const TITLE = `Lovely and crunchy ${Date.now() % 1_000_000}`;
let shop: Page;
let console_: Page;

async function stockOf(page: Page, sku: string): Promise<number> {
  await page.goto("/admin/inventory");
  const main = page.getByRole("main");
  await main
    .getByRole("searchbox", { name: "Search by SKU or name" })
    .fill(sku);
  const row = main.getByRole("row").filter({ hasText: sku });
  await expect(row).toHaveCount(1);
  const cell = await row.getByRole("cell").nth(2).innerText();
  return Number(cell.match(/\d+/)![0]);
}

async function newPage(browser: Browser) {
  return (await browser.newContext()).newPage();
}

test.beforeAll(async ({ browser }) => {
  shop = await newPage(browser);
  console_ = await newPage(browser);
  await signIn(console_, OWNER.email, OWNER.password);
});
test.afterAll(async () => {
  await shop.context().close();
  await console_.context().close();
});

let stockBefore = 0;

test("10 · 19 · a customer registers, orders signed in, and stock moves with the order", async () => {
  stockBefore = await stockOf(console_, ITEM.sku);

  await register(shop, customer);
  await addToBasket(shop, ITEM.slug, { option: ITEM.option, quantity: 2 });
  number = await placeOrder(shop);
  await expect(
    shop.getByRole("main").getByText("Your order is placed"),
  ).toBeVisible();

  // 19: the order claimed exactly what it sold.
  expect(await stockOf(console_, ITEM.sku)).toBe(stockBefore - 2);

  // 10: in their history without re-entering anything.
  await shop.goto("/account/orders");
  await expect(
    shop.getByRole("main").getByRole("link", { name: number }),
  ).toBeVisible();
});

test("12 · 13 · 16 · the console confirms, processes and delivers it; the customer is told", async () => {
  await openAdminOrder(console_, number);
  await moveOrder(console_, [
    "Confirmed",
    "Processing",
    "Ready to ship",
    "Delivered",
  ]);
  // Cash on delivery is money received only once someone records it.
  const main = console_.getByRole("main");
  await expect(main.getByText(/· Unpaid/)).toBeVisible();
  await main
    .getByRole("textbox", { name: "Reference" })
    .fill("RIDER-RECEIPT-1");
  await main.getByRole("button", { name: "Record cash" }).click();
  await expect(main.getByText(/· Paid/)).toBeVisible();

  // The customer sees the new status…
  await shop.goto("/account/orders");
  await shop.getByRole("main").getByRole("link", { name: number }).click();
  await expect(
    shop.getByRole("main").getByText("Delivered").first(),
  ).toBeVisible();

  // …and gets an email about it (outbox → Mailpit).
  await expect
    .poll(
      async () =>
        (await mailsTo(customer.email)).some(
          (m) => m.Snippet.includes(number) && /delivered/.test(m.Snippet),
        ),
      { timeout: 45_000, intervals: [1_000, 2_000, 5_000] },
    )
    .toBe(true);
});

test("17 · the customer reviews what they received; it shows once approved, as a verified purchase", async () => {
  await shop.goto(`/product/${ITEM.slug}`);
  const reviews = shop
    .getByRole("main")
    .getByRole("region", { name: "Reviews" });
  await reviews.getByRole("button", { name: "Write a review" }).click();
  // The radios are visually hidden behind star glyphs: click the star, as a
  // shopper does.
  await reviews.locator("label").filter({ hasText: "5 stars" }).click();
  await expect(reviews.getByRole("radio", { name: "5 stars" })).toBeChecked();
  await reviews.getByLabel("Title (optional)").fill(TITLE);
  await reviews
    .getByLabel("Your review")
    .fill("Fresh, not too sweet, and they arrived intact.");
  await reviews.getByRole("button", { name: "Send review" }).click();
  await expect(reviews.getByText("Waiting for approval")).toBeVisible();

  // Not public until someone approves it.
  const anon = await newPage(shop.context().browser()!);
  await anon.goto(`/product/${ITEM.slug}`);
  await expect(anon.getByRole("main").getByText(TITLE)).toHaveCount(0);

  await console_.goto("/admin/reviews");
  const item = console_
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: TITLE });
  await item.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(item).toHaveCount(0);

  // Publishing refreshes the storefront's cached reviews (D-55): within
  // moments, not after the cache would have expired on its own (minutes).
  const published = anon
    .getByRole("main")
    .getByRole("region", { name: "Reviews" });
  await expect(async () => {
    await anon.goto(`/product/${ITEM.slug}`);
    await expect(published.getByText(TITLE)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  await expect(
    published
      .getByRole("listitem")
      .filter({ hasText: TITLE })
      .getByText("Verified purchase"),
  ).toBeVisible();
  await anon.context().close();
});

test("18 · 19 · the customer asks for a return; the console approves, receives and refunds it, and stock comes back", async () => {
  await shop.goto("/account/orders");
  await shop.getByRole("main").getByRole("link", { name: number }).click();
  const main = shop.getByRole("main");
  await main.getByLabel("Reason").selectOption({ label: "Arrived damaged" });
  await main
    .getByRole("combobox", { name: new RegExp(ITEM.name) })
    .selectOption("1");
  await main.getByRole("button", { name: "Request a return" }).click();
  // The API's notice confirms it (D-110); the order then shows the return.
  await expect(
    shop.getByRole("status").filter({ hasText: "We have your return request" }),
  ).toBeVisible();

  await console_.goto("/admin/returns");
  await console_
    .getByRole("main")
    .getByRole("row")
    .filter({ hasText: number })
    .getByRole("button", { name: "Open" })
    .click();
  const detail = console_
    .getByRole("main")
    .getByRole("region", { name: `Return for ${number}` });
  await detail.getByRole("button", { name: "Approve", exact: true }).click();
  await detail.getByLabel("Fit to sell again").check();
  await detail.getByRole("button", { name: "Goods received" }).click();
  await expect(detail.getByText("(back in stock)")).toBeVisible();

  // Cash was collected on delivery, so completing it records the refund.
  await expect(detail.getByText(/Refund due/)).toBeVisible();
  await detail.getByLabel("Reference").fill("CASH-RETURN-1");
  await detail
    .getByRole("button", { name: "Record refund and complete" })
    .click();
  await expect(detail.getByText(/Refunded ৳/)).toBeVisible();

  // 19: the returned packet went back on the shelf, the kept one did not.
  expect(await stockOf(console_, ITEM.sku)).toBe(stockBefore - 1);

  await shop.reload();
  await expect(shop.getByRole("main").getByText("Completed")).toBeVisible();
});
