import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageViews } from "@/components/analytics";
import { CategoryNav } from "@/components/catalogue/category-nav";
import {
  ConsentBanner,
  ConsentSettingsButton,
} from "@/components/consent-banner";
import { RuntimeOnly } from "@/components/runtime-only";
import { SiteHeader } from "@/components/site-header";
import { WithStore } from "@/components/store-provider";
import { MenuLink } from "@/components/content/menu-link";
import { getFooterPages, getMenus } from "@/lib/content/server";
import { isLocale, localePath } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import Link from "next/link";

async function Nav({ params }: Pick<LayoutProps<"/[lang]">, "params">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <RuntimeOnly>
      <CategoryNav locale={lang} />
    </RuntimeOnly>
  );
}

/** Page views need the language, which is behind the params promise. */
async function Views({ params }: Pick<LayoutProps<"/[lang]">, "params">) {
  const { lang } = await params;
  return isLocale(lang) ? <PageViews locale={lang} /> : null;
}

/** Published pages staff put in the footer (M-45), then their footer links (D-58). */
async function FooterPages({ params }: Pick<LayoutProps<"/[lang]">, "params">) {
  const { lang } = await params;
  if (!isLocale(lang)) return null;
  const [pages, menus] = await Promise.all([
    getFooterPages(lang).catch(() => []),
    getMenus(lang).catch(() => ({ header: [], footer: [] })),
  ]);
  if (!pages.length && !menus.footer.length) return null;
  return (
    <nav aria-label={getMessages(lang).footer.pages}>
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        <li>
          <Link href={localePath(lang, "/blog")} className="hover:underline">
            {getMessages(lang).blog.title}
          </Link>
        </li>
        {pages.map((p) => (
          <li key={p.slug}>
            <Link
              href={localePath(lang, `/${p.slug}`)}
              className="hover:underline"
            >
              {p.title}
            </Link>
          </li>
        ))}
        {menus.footer.map((m) => (
          <li key={m.href}>
            <MenuLink locale={lang} item={m} className="hover:underline" />
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function StorefrontLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  return (
    <>
      <WithStore
        fallback={<div className="h-16 border-b border-biscuit bg-ivory" />}
      >
        <SiteHeader />
      </WithStore>
      <Suspense fallback={null}>
        <Nav params={params} />
      </Suspense>
      <Suspense fallback={null}>
        <Views params={params} />
      </Suspense>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        {children}
      </div>
      <footer className="border-t border-biscuit">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-cocoa/70">
          <span className="font-display text-base text-cocoa">NASCH</span>
          <Suspense fallback={null}>
            <RuntimeOnly>
              <FooterPages params={params} />
            </RuntimeOnly>
          </Suspense>
          <ConsentSettingsButton />
        </div>
      </footer>
      <ConsentBanner />
    </>
  );
}
