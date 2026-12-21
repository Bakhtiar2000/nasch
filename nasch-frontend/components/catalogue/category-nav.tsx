import Link from "next/link";
import { getCategoryTree } from "@/lib/catalogue/server";
import { localePath, type Locale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export async function CategoryNav({ locale }: { locale: Locale }) {
  const tree = await getCategoryTree(locale).catch(() => []);
  const t = getMessages(locale);
  if (!tree.length) return null;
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
      </ul>
    </nav>
  );
}
