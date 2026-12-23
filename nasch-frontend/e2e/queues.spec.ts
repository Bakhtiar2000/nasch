import { expect, test } from "@playwright/test";
import { addToBasket, newPhone, OWNER, placeOrder, signIn } from "./helpers";

/** Order filters and the team's saved queues (M-23, D-59). */
test("staff filter orders by method and total, save the filters as a queue, and reopen it with a live count", async ({
  page,
  browser,
}) => {
  const who = `Queue Shopper ${Date.now() % 1_000_000}`;
  await addToBasket(page);
  const number = await placeOrder(page, { name: who, phone: newPhone() });

  const desk = await (await browser.newContext()).newPage();
  await signIn(desk, OWNER.email, OWNER.password);
  await desk.goto("/en/admin/orders");
  const main = desk.getByRole("main");

  await main.getByLabel("Search orders").fill(who);
  await main.getByRole("button", { name: "Search", exact: true }).click();
  await expect(main.getByRole("link", { name: number })).toBeVisible();

  await main.getByText("More filters").click();
  await main.getByLabel("Method").selectOption({ label: "Cash on delivery" });
  // The form checks a range before asking the API.
  await main.getByLabel("Total from (৳)").fill("900");
  await main.getByLabel("Total up to (৳)").fill("100");
  await main.getByRole("button", { name: "Apply filters" }).click();
  await expect(
    main.getByText("The highest total must not be below the lowest"),
  ).toBeVisible();
  await main.getByLabel("Total up to (৳)").fill("");
  await main.getByLabel("Total from (৳)").fill("1");
  await main.getByRole("button", { name: "Apply filters" }).click();
  await expect(main.getByText("More filters (2)")).toBeVisible();
  await expect(main.getByRole("link", { name: number })).toBeVisible();
  // Above the order's total: nothing.
  await main.getByLabel("Total from (৳)").fill("999999");
  await main.getByRole("button", { name: "Apply filters" }).click();
  await expect(main.getByText("No orders match.")).toBeVisible();
  await main.getByLabel("Total from (৳)").fill("1");
  await main.getByRole("button", { name: "Apply filters" }).click();
  await expect(main.getByRole("link", { name: number })).toBeVisible();

  const name = `COD ${who}`;
  await main.getByLabel("Queue name").fill(name);
  await main.getByRole("button", { name: "Save as a queue" }).click();
  const queues = main.getByRole("region", { name: "Saved queues" });
  const queue = queues.getByRole("button", { name: new RegExp(`^${name}`) });
  await expect(queue).toHaveText(`${name}1`);
  await expect(queue).toHaveAttribute("aria-pressed", "true");

  try {
    // Away and back: the queue brings every filter with it.
    await main.getByRole("button", { name: "Show all orders" }).click();
    await expect(queue).toHaveAttribute("aria-pressed", "false");
    await queue.click();
    await expect(main.getByLabel("Search orders")).toHaveValue(who);
    await expect(main.getByText("More filters (2)")).toBeVisible();
    await expect(main.getByLabel("Method")).toHaveValue("COD");
    await expect(main.getByRole("link", { name: number })).toBeVisible();
    await expect(main.getByText(/^1 orders/)).toBeVisible();
  } finally {
    await queues.getByRole("button", { name: `Delete queue ${name}` }).click();
    await expect(queue).toHaveCount(0);
  }
});
