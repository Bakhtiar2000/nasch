"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { can } from "@/lib/permissions";
import { useAppSelector } from "@/lib/store/hooks";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/site.config";

const NAV: {
  href: string;
  label: string;
  permission?: string;
  owner?: boolean;
}[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/reports", label: "Reports", permission: "reports.view" },
  { href: "/admin/orders", label: "Orders", permission: "orders.view" },
  {
    href: "/admin/customers",
    label: "Customers",
    permission: "customers.view",
  },
  { href: "/admin/products", label: "Products", permission: "products.view" },
  // Hidden while the shop has one category (site.config.ts); the page still
  // opens by address, for the rare change to that one category.
  ...(siteConfig.catalogue.categories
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
    href: "/admin/returns",
    label: "Returns",
    permission: "returns.manage",
  },
  {
    href: "/admin/leads",
    label: "Leads",
    permission: "crm.manage",
  },
  {
    href: "/admin/abandoned-carts",
    label: "Abandoned baskets",
    permission: "crm.manage",
  },
  {
    href: "/admin/reviews",
    label: "Reviews",
    permission: "reviews.moderate",
  },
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
  { href: "/admin/coupons", label: "Coupons", permission: "marketing.manage" },
  {
    href: "/admin/campaigns",
    label: "Campaigns",
    permission: "marketing.manage",
  },
  {
    href: "/admin/content",
    label: "Pages & journal",
    permission: "content.manage",
  },
  {
    href: "/admin/homepage",
    label: "Homepage",
    permission: "content.manage",
  },
  {
    href: "/admin/popups",
    label: "Welcome pop-up",
    permission: "content.manage",
  },
  {
    href: "/admin/menus",
    label: "Menus",
    permission: "content.manage",
  },
  {
    href: "/admin/redirects",
    label: "Redirects",
    permission: "content.manage",
  },
  {
    href: "/admin/newsletter",
    label: "Newsletter",
    permission: "marketing.manage",
  },
  {
    href: "/admin/shipping",
    label: "Delivery rates",
    permission: "shipping.manage",
  },
  { href: "/admin/team", label: "Team", permission: "staff.manage" },
  // "owner" is held by no role, so only the owner sees it (the API agrees).
  { href: "/admin/integrations", label: "Integrations", permission: "owner" },
  {
    href: "/admin/settings",
    label: "Settings",
    permission: "settings.manage",
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useAppSelector((s) => s.auth.user);
  const here = pathname;
  // The console's one `main` landmark (storefront pages render their own).
  if (here.endsWith("/accept-invite")) return <main>{children}</main>;
  return (
    <div className="grid gap-8 md:grid-cols-[13rem_1fr] print:block">
      <nav
        aria-label="Console"
        className="md:sticky md:top-4 md:self-start print:hidden"
      >
        <ul className="flex gap-1 overflow-x-auto md:flex-col">
          {NAV.filter((n) => !n.permission || can(user, n.permission)).map(
            (n) => {
              const on =
                n.href === "/admin"
                  ? here === "/admin"
                  : here.startsWith(n.href);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "block whitespace-nowrap rounded-md px-3 py-2 text-sm",
                      on ? "bg-cocoa text-ivory" : "hover:bg-biscuit/40",
                    )}
                  >
                    {n.label}
                  </Link>
                </li>
              );
            },
          )}
        </ul>
      </nav>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
