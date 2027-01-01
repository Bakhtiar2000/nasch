import { can, type SessionUser } from "../permissions";
import type { ConsoleSummary } from "../store/console-api";

/**
 * The console menu (D-109): a few pages on their own, the rest in groups by
 * the kind of work, so a menu of thirty links reads as six. A link shows only
 * when its permission is held; a group with no link left is not shown.
 */

export interface NavLink {
  href: string;
  label: string;
  /** "owner" means the owner alone. */
  permission?: string;
}

export interface NavGroup {
  id: string;
  /** Null for the links that stand on their own at the top. */
  label: string | null;
  links: NavLink[];
}

export function navGroups(opts: { categories: boolean }): NavGroup[] {
  return [
    {
      id: "top",
      label: null,
      links: [
        { href: "/admin", label: "Overview" },
        {
          href: "/admin/reports",
          label: "Reports",
          permission: "reports.view",
        },
      ],
    },
    {
      id: "sales",
      label: "Sales",
      links: [
        { href: "/admin/orders", label: "Orders", permission: "orders.view" },
        {
          href: "/admin/customers",
          label: "Customers",
          permission: "customers.view",
        },
        {
          href: "/admin/returns",
          label: "Returns",
          permission: "returns.manage",
        },
        { href: "/admin/leads", label: "Leads", permission: "crm.manage" },
        {
          href: "/admin/abandoned-carts",
          label: "Abandoned baskets",
          permission: "crm.manage",
        },
        {
          href: "/admin/blocklist",
          label: "Blocked contacts",
          permission: "orders.manage",
        },
      ],
    },
    {
      id: "catalogue",
      label: "Catalogue",
      links: [
        {
          href: "/admin/products",
          label: "Products",
          permission: "products.view",
        },
        // Hidden while the shop has one category (site.config.ts); the page
        // still opens by address, for the rare change to that one category.
        ...(opts.categories
          ? [
              {
                href: "/admin/categories",
                label: "Categories",
                permission: "products.view",
              },
            ]
          : []),
        {
          href: "/admin/collections",
          label: "Collections",
          permission: "products.view",
        },
        {
          href: "/admin/attributes",
          label: "Attributes & types",
          permission: "products.view",
        },
        {
          href: "/admin/reviews",
          label: "Reviews",
          permission: "reviews.moderate",
        },
        {
          href: "/admin/questions",
          label: "Product questions",
          permission: "reviews.moderate",
        },
      ],
    },
    {
      id: "stock",
      label: "Stock",
      links: [
        {
          href: "/admin/inventory",
          label: "Inventory",
          permission: "inventory.view",
        },
        {
          href: "/admin/lots",
          label: "Lots & expiry",
          permission: "inventory.view",
        },
        {
          href: "/admin/stock-takes",
          label: "Stock takes",
          permission: "inventory.view",
        },
        {
          href: "/admin/purchases",
          label: "Suppliers & purchases",
          permission: "inventory.view",
        },
        {
          href: "/admin/production",
          label: "Kitchen capacity",
          permission: "inventory.view",
        },
      ],
    },
    {
      id: "marketing",
      label: "Marketing",
      links: [
        {
          href: "/admin/coupons",
          label: "Coupons",
          permission: "marketing.manage",
        },
        {
          href: "/admin/campaigns",
          label: "Campaigns",
          permission: "marketing.manage",
        },
        {
          href: "/admin/newsletter",
          label: "Newsletter",
          permission: "marketing.manage",
        },
        {
          href: "/admin/popups",
          label: "Welcome pop-up",
          permission: "content.manage",
        },
      ],
    },
    {
      id: "website",
      label: "Website",
      links: [
        {
          href: "/admin/homepage",
          label: "Homepage",
          permission: "content.manage",
        },
        {
          href: "/admin/content",
          label: "Pages & journal",
          permission: "content.manage",
        },
        { href: "/admin/menus", label: "Menus", permission: "content.manage" },
        {
          href: "/admin/redirects",
          label: "Redirects",
          permission: "content.manage",
        },
      ],
    },
    {
      id: "admin",
      label: "Administration",
      links: [
        {
          href: "/admin/shipping",
          label: "Delivery rates",
          permission: "shipping.manage",
        },
        { href: "/admin/team", label: "Team", permission: "staff.manage" },
        {
          href: "/admin/integrations",
          label: "Integrations",
          permission: "owner",
        },
        {
          href: "/admin/settings",
          label: "Settings",
          permission: "settings.manage",
        },
        // Every console account's own sign-in; no permission (the API agrees).
        { href: "/admin/security", label: "Two-factor sign-in" },
      ],
    },
  ];
}

const allowed = (user: SessionUser | null, l: NavLink) =>
  !l.permission ||
  (l.permission === "owner" ? user?.role === "OWNER" : can(user, l.permission));

/** The groups and links this account may open; empty groups dropped. */
export function visibleNav(
  groups: NavGroup[],
  user: SessionUser | null,
): NavGroup[] {
  return groups
    .map((g) => ({ ...g, links: g.links.filter((l) => allowed(user, l)) }))
    .filter((g) => g.links.length > 0);
}

/** A link is open for its own page and the pages under it, never a sibling's prefix. */
export const isHere = (href: string, pathname: string) =>
  href === "/admin"
    ? pathname === "/admin"
    : pathname === href || pathname.startsWith(`${href}/`);

/** The group of the page being shown, if any. */
export const groupOf = (groups: NavGroup[], pathname: string) =>
  groups.find((g) => g.links.some((l) => isHere(l.href, pathname)))?.id;

/**
 * Waiting work per menu link, from the console summary: orders to confirm
 * and on hold, returns asked for, reviews and questions to moderate, new
 * leads, lots near expiry. Zero is left out, so no badge shows.
 */
export function navBadges(
  s: ConsoleSummary | undefined,
): Record<string, number> {
  if (!s) return {};
  const counts: Record<string, number> = {
    "/admin/orders": s.orders ? s.orders.toConfirm + s.orders.held : 0,
    "/admin/returns": s.returns?.requested ?? 0,
    "/admin/reviews": s.moderation?.reviews ?? 0,
    "/admin/questions": s.moderation?.questions ?? 0,
    "/admin/leads": s.leads?.new ?? 0,
    "/admin/lots": s.stock?.expiringLots ?? 0,
  };
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
}
