import { MenuLink } from "@/components/content/menu-link";
import { NavLink } from "@/components/nav-link";
import { getCategoryTree } from "@/lib/catalogue/server";
import { getMenus } from "@/lib/content/server";
import { siteConfig } from "@/site.config";
import { t } from "@/lib/messages";

// 44px tall: a thumb-sized target in the phone's row, centred in the desktop bar.
const ITEM =
  "inline-flex min-h-11 items-center whitespace-nowrap text-[0.95rem] tracking-wide text-cocoa/85 transition-colors hover:text-cocoa aria-[current=page]:text-cocoa";

/**
 * The storefront's main links: the shop, collections, journal and custom
 * orders, then (while categories are switched on in site.config.ts) the
 * categories, then the links staff add in the console (D-58).
 */
export async function SiteNav() {
  const [tree, menus] = await Promise.all([
    siteConfig.catalogue.categories
      ? getCategoryTree().catch(() => [])
      : Promise.resolve([]),
    getMenus().catch(() => ({ header: [], footer: [] })),
  ]);
  const fixed = [
    { href: "/shop", label: t.nav.shop },
    { href: "/collections", label: t.home.collections },
    { href: "/blog", label: t.blog.title },
    { href: "/custom-orders", label: t.inquiry.nav },
  ];
  return (
    <nav aria-label={t.nav.main} className="min-w-0 flex-1 lg:flex-none">
      <ul className="no-scrollbar fade-x flex items-center gap-6 overflow-x-auto pe-8 lg:pe-0 lg:[mask-image:none] lg:gap-8">
        {fixed.map((l) => (
          <li key={l.href}>
            <NavLink href={l.href} className={ITEM}>
              {l.label}
            </NavLink>
          </li>
        ))}
        {tree.map((c) => (
          <li key={c.slug}>
            <NavLink href={`/category/${c.slug}`} className={ITEM}>
              {c.name}
            </NavLink>
          </li>
        ))}
        {/* Staff links last, in the order they saved (D-58). */}
        {menus.header.map((m) => (
          <li key={m.href}>
            <MenuLink item={m} className={ITEM} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
