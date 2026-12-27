import { expect, test, type APIRequestContext } from "@playwright/test";
import { addToBasket, newPhone, placeOrder, register, signIn } from "./helpers";

/**
 * Scenario 20: nobody reaches what is not theirs, in the browser or by calling
 * the API directly (the console hiding a button is not the protection).
 */
const API = `${process.env.UI_API_ORIGIN ?? "http://localhost:5000"}/api/v1`;
const PASSWORD = "Customer-Pass-1!";

async function customerToken(request: APIRequestContext) {
  const phone = newPhone();
  const r = await request.post(`${API}/auth/register`, {
    data: { fullName: "Access Check", phone, password: PASSWORD },
  });
  expect(r.ok()).toBe(true);
  return { phone, token: (await r.json()).data.accessToken as string };
}

test("20 · a visitor is sent to sign in, and a customer cannot open the console", async ({
  page,
}) => {
  await page.goto("/admin/orders");
  await page.waitForURL(/\/login/);

  const phone = newPhone();
  await register(page, { name: "Curious Customer", phone, password: PASSWORD });
  await page.goto("/admin/orders");
  await expect(
    page.getByText("Your account cannot open the console."),
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("20 · the API refuses console routes without the permission, whatever the browser shows", async ({
  request,
}) => {
  expect((await request.get(`${API}/admin/orders`)).status()).toBe(401);
  const { token } = await customerToken(request);
  const asCustomer = { authorization: `Bearer ${token}` };
  for (const path of [
    "/admin/orders",
    "/admin/customers",
    "/admin/reports/overview",
    "/integrations",
    "/team/members",
  ]) {
    const status = (
      await request.get(`${API}${path}`, { headers: asCustomer })
    ).status();
    expect(status, path).toBe(403);
  }
});

test("20 · one customer cannot read another's order", async ({
  page,
  request,
}) => {
  // Customer A places an order in the browser…
  const phone = newPhone();
  await register(page, { name: "Customer A", phone, password: PASSWORD });
  await addToBasket(page);
  const number = await placeOrder(page);

  // …customer B asks the API for it by number: it does not exist for them.
  const { token } = await customerToken(request);
  const r = await request.get(`${API}/orders/${number}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  expect(r.status()).toBe(404);
  expect(JSON.stringify(await r.json())).not.toContain(phone.slice(-8));

  // A signed-out browser sees no account pages.
  await page.context().clearCookies();
  await page.goto("/account/orders");
  await expect(page.getByRole("main").getByText(number)).toHaveCount(0);
  await signIn(page, phone, PASSWORD);
  await page.goto("/account/orders");
  await expect(
    page.getByRole("main").getByRole("link", { name: number }),
  ).toBeVisible();
});
