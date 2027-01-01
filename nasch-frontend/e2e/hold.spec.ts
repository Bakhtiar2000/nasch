import { expect, test } from "@playwright/test";
import {
  addToBasket,
  confirmMove,
  newPhone,
  openAdminOrder,
  OWNER,
  placeOrder,
  signIn,
} from "./helpers";

/** Order hold in the console (M-23, D-57). */
test("staff hold an order: it can be confirmed but not made up until released; the customer never sees why", async ({
  page,
  browser,
}) => {
  const phone = newPhone();
  await addToBasket(page);
  const number = await placeOrder(page, { name: "Hold Check", phone });

  const console_ = await (await browser.newContext()).newPage();
  await signIn(console_, OWNER.email, OWNER.password);
  await openAdminOrder(console_, number);
  const main = console_.getByRole("main");
  await main
    .getByLabel("Reason for the hold (staff only)")
    .fill("Call to check the address");
  await main.getByRole("button", { name: "Put on hold" }).click();

  const held = main.getByRole("region", { name: "On hold" });
  await expect(held.getByText("Call to check the address")).toBeVisible();
  const move = main.getByRole("region", { name: "Move this order" });
  await move.getByRole("button", { name: "Confirmed", exact: true }).click();
  await confirmMove(console_);
  await expect(
    main.getByText("Confirmed", { exact: true }).first(),
  ).toBeVisible();
  // Held: nothing that makes it up is offered.
  await expect(
    move.getByRole("button", { name: "Processing", exact: true }),
  ).toHaveCount(0);

  // The list finds it with the filter.
  await console_.goto("/admin/orders");
  await console_.getByRole("main").getByLabel("On hold only").check();
  await expect(
    console_.getByRole("main").getByRole("link", { name: number }),
  ).toBeVisible();

  // The customer's tracking shows the order, never the hold.
  await page.goto(`/order/${number}`);
  await expect(page.getByRole("main").getByText(number)).toBeVisible();
  await expect(page.getByText("check the address")).toHaveCount(0);

  await openAdminOrder(console_, number);
  await console_.getByRole("button", { name: "Release hold" }).click();
  await expect(
    console_.getByRole("main").getByRole("region", { name: "On hold" }),
  ).toHaveCount(0);
  await expect(
    console_
      .getByRole("main")
      .getByRole("region", { name: "Move this order" })
      .getByRole("button", { name: "Processing", exact: true }),
  ).toBeVisible();
  await expect(
    console_.getByRole("main").getByRole("region", { name: "Timeline" }),
  ).toContainText("Hold released");
  await console_.context().close();
});
