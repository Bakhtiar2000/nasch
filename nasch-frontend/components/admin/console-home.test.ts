import { describe, expect, it } from "vitest";
import { tasksOf } from "./console-home";

describe("console home tasks", () => {
  it("lists only what this account may see, each linked to its list", () => {
    const tasks = tasksOf({
      orders: { toConfirm: 4, held: 0, cashToCollect: 2 },
      stock: { low: 1, expiringLots: 0, expiryWindowDays: 14 },
    });
    expect(tasks.map((t) => [t.key, t.count])).toEqual([
      ["confirm", 4],
      ["held", 0],
      ["cash", 2],
      ["low", 1],
      ["lots", 0],
    ]);
    expect(tasks.find((t) => t.key === "low")?.href).toBe(
      "/admin/inventory?low=true",
    );
    expect(tasks.find((t) => t.key === "lots")?.hint).toMatch(/14 days/);
  });

  it("has nothing to show an account with no parts", () => {
    expect(tasksOf({})).toEqual([]);
  });
});
