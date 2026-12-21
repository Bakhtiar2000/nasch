"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { localePath } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { useAppSelector } from "@/lib/store/hooks";
import { cn } from "@/lib/utils";

const NAV: {
  href: string;
  label: string;
  permission?: string;
  owner?: boolean;
}[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/orders", label: "Orders", permission: "orders.view" },
  { href: "/admin/products", label: "Products", permission: "products.view" },
  {
    href: "/admin/categories",
    label: "Categories",
    permission: "products.view",
  },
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
    href: "/admin/inventory",
    label: "Inventory",
    permission: "inventory.view",
  },
  { href: "/admin/coupons", label: "Coupons", permission: "marketing.manage" },
  {
    href: "/admin/shipping",
    label: "Delivery rates",
    permission: "shipping.manage",
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { locale } = useLocale();
  const pathname = usePathname();
  const user = useAppSelector((s) => s.auth.user);
  const here = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
  if (here.endsWith("/accept-invite")) return <>{children}</>;
  return (
    <div className="grid gap-8 md:grid-cols-[13rem_1fr]">
      <nav aria-label="Console" className="md:sticky md:top-4 md:self-start">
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
                    href={localePath(locale, n.href)}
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
      <div className="min-w-0">{children}</div>
    </div>
  );
}
