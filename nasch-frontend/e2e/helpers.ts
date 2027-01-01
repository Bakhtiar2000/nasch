import { expect, type Page } from "@playwright/test";

/** Seeded by `npm run ui:prepare` (nasch-backend/prisma/ui-prepare.ts). */
export const OWNER = {
  email: "owner@ui.nasch.local",
  password: "Ui-Owner-Pass-1!",
};
/** Development catalogue (`seed:dev`): 50 g in stock (40), coupon WELCOME10. */
export const PRODUCT = { slug: "velvet-dark-70", name: "Velvet Dark 70%" };
export const COUPON = "WELCOME10";
export const MAILPIT = "http://localhost:8026";

/** A Bangladeshi mobile number no other test (or earlier run) has used. */
export function newPhone(): string {
  const digits = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  return `017${digits}`;
}

export async function signIn(page: Page, id: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Mobile number or email").fill(id);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

export async function register(
  page: Page,
  c: { name: string; phone: string; email?: string; password: string },
) {
  await page.goto("/register");
  const main = page.getByRole("main");
  await main.getByLabel("Full name").fill(c.name);
  await main.getByLabel("Mobile number").fill(c.phone);
  if (c.email) await main.getByLabel("Email (optional)").fill(c.email);
  await main.getByLabel("Password").fill(c.password);
  await main.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/register"));
}

export async function addToBasket(
  page: Page,
  slug = PRODUCT.slug,
  opts: { option?: string; quantity?: number } = {},
) {
  await page.goto(`/product/${slug}`);
  const main = page.getByRole("main");
  if (opts.option) await main.getByRole("radio", { name: opts.option }).check();
  if (opts.quantity)
    await main.getByLabel("Quantity").selectOption(String(opts.quantity));
  await main.getByRole("button", { name: "Add to basket" }).click();
  // The API's notice says it went in (D-110).
  await expect(
    page.getByRole("status").filter({ hasText: "Added to your basket" }),
  ).toBeVisible();
}

/**
 * Fills the checkout as far as the button. Contact fields are filled only when
 * given (a signed-in customer's are prefilled). Returns the order number.
 */
export async function placeOrder(
  page: Page,
  c: { name?: string; phone?: string; email?: string; coupon?: string } = {},
): Promise<string> {
  await page.goto("/checkout");
  const main = page.getByRole("main");
  if (c.name) await main.getByLabel("Full name").fill(c.name);
  if (c.phone) await main.getByLabel("Mobile number").fill(c.phone);
  if (c.email) await main.getByLabel("Email (optional)").fill(c.email);
  await main.getByLabel("Division").selectOption({ label: "Dhaka" });
  await main.getByLabel("District").selectOption({ label: "Dhaka" });
  await main.getByLabel("Thana / Upazila").selectOption({ label: "Banani" });
  await main.getByLabel("House, road, area").fill("House 7, Road 11");
  if (c.coupon) {
    await main.getByLabel("Coupon code").fill(c.coupon);
    await main.getByRole("button", { name: "Apply" }).click();
    await expect(main.getByText("Coupon applied")).toBeVisible();
  }
  await main.getByRole("button", { name: "Place order" }).click();
  await page.waitForURL(/\/order\/NSC-\d+/);
  return page.url().match(/NSC-\d+/)![0];
}

/** Opens an order in the console by its number. */
export async function openAdminOrder(page: Page, number: string) {
  await page.goto("/admin/orders");
  const main = page.getByRole("main");
  // The search runs as you type (D-109).
  await main.getByLabel("Search orders").fill(number);
  await main.getByRole("link", { name: number }).click();
  await expect(
    page.getByRole("main").getByRole("heading", { level: 1, name: number }),
  ).toBeVisible();
}

/** Steps the customer is told about: the console asks first (D-109). */
const TELLS_CUSTOMER = new Set([
  "Confirmed",
  "Shipped",
  "Out for delivery",
  "Delivered",
]);

/** Answers yes to the console's "the customer gets a message" question. */
export async function confirmMove(page: Page) {
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Mark as / })
    .click();
}

/** Moves the open console order through `steps` (button labels), in order. */
export async function moveOrder(page: Page, steps: string[]) {
  const panel = page
    .getByRole("main")
    .getByRole("region", { name: "Move this order" });
  const timeline = page
    .getByRole("main")
    .getByRole("region", { name: "Timeline" });
  for (const step of steps) {
    await panel.getByRole("button", { name: step, exact: true }).click();
    if (TELLS_CUSTOMER.has(step)) await confirmMove(page);
    await expect(
      timeline.getByText(step, { exact: false }).last(),
    ).toBeVisible();
  }
}

/** Mailpit messages to an address (newest first). */
export async function mailsTo(address: string) {
  const r = await fetch(
    `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`,
  );
  const body = (await r.json()) as {
    messages: { Subject: string; Snippet: string }[];
  };
  return body.messages;
}
