import Link from "next/link";
import { MenuLink } from "@/components/content/menu-link";
import { getCategoryTree } from "@/lib/catalogue/server";
import { getMenus } from "@/lib/content/server";
import { localePath, type Locale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export async function CategoryNav({ locale }: { locale: Locale }) {
  const [tree, menus] = await Promise.all([
    getCategoryTree(locale).catch(() => []),
    getMenus(locale).catch(() => ({ header: [], footer: [] })),
  ]);
  const t = getMessages(locale);
  if (!tree.length && !menus.header.length) return null;
  return (
    <nav
      aria-label={t.home.shopByCategory}
      className="border-b border-biscuit/60 bg-cream"
    >
      <ul className="mx-auto flex max-w-6xl gap-5 overflow-x-auto px-4 py-2 text-sm">
        <li>
          <Link
            href={localePath(locale, "/shop")}
            className="whitespace-nowrap hover:underline"
          >
            {t.shop.all}
          </Link>
        </li>
        {tree.map((c) => (
          <li key={c.slug}>
            <Link
              href={localePath(locale, `/category/${c.slug}`)}
              className="whitespace-nowrap hover:underline"
            >
              {c.name}
            </Link>
          </li>
        ))}
        {/* Staff links after the categories (D-58). */}
        {menus.header.map((m) => (
          <li key={m.href}>
            <MenuLink
              locale={locale}
              item={m}
              className="whitespace-nowrap hover:underline"
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
