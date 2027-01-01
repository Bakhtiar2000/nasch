import { describe, expect, it } from "vitest";
import type { SessionUser } from "../permissions";
import {
  groupOf,
  isHere,
  navBadges,
  navGroups,
  visibleNav,
} from "./console-nav";

const user = (role: SessionUser["role"], permissions: string[] = []) =>
  ({ role, permissions }) as SessionUser;
const groups = navGroups({ categories: false });
const hrefs = (g: ReturnType<typeof visibleNav>) =>
  g.flatMap((x) => x.links.map((l) => l.href));

describe("console menu", () => {
  it("gives the owner every page, integrations included", () => {
    const all = hrefs(visibleNav(groups, user("OWNER")));
    expect(all).toContain("/admin/integrations");
    expect(all).toContain("/admin/questions");
    expect(all).not.toContain("/admin/categories");
  });

  it("drops links a role cannot open and groups left empty", () => {
    const g = visibleNav(groups, user("STAFF", ["orders.view"]));
    expect(g.map((x) => x.id)).toEqual(["top", "sales", "admin"]);
    expect(hrefs(g)).toEqual(["/admin", "/admin/orders", "/admin/security"]);
  });

  it("never lists a page twice", () => {
    const all = hrefs(
      visibleNav(navGroups({ categories: true }), user("OWNER")),
    );
    expect(new Set(all).size).toBe(all.length);
  });

  it("knows the open page without confusing sibling prefixes", () => {
    expect(isHere("/admin/products", "/admin/products/new")).toBe(true);
    expect(isHere("/admin/products", "/admin/production")).toBe(false);
    expect(isHere("/admin", "/admin/orders")).toBe(false);
    expect(groupOf(groups, "/admin/orders/abc")).toBe("sales");
    expect(groupOf(groups, "/admin/lots")).toBe("stock");
  });

  it("counts waiting work per link and leaves zeros out", () => {
    expect(
      navBadges({
        orders: { toConfirm: 2, held: 1, cashToCollect: 5 },
        moderation: { reviews: 0, questions: 3 },
      }),
    ).toEqual({ "/admin/orders": 3, "/admin/questions": 3 });
    expect(navBadges(undefined)).toEqual({});
  });
});
