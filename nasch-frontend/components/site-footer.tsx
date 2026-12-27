import { Suspense } from "react";
import Link from "next/link";
import { MeltedEdge } from "@/components/brand/decor";
import { ConsentSettingsButton } from "@/components/consent-banner";
import { SocialLinks } from "@/components/brand/social-icons";
import { MenuLink } from "@/components/content/menu-link";
import { Mascot } from "@/components/delight/mascot";
import { RuntimeOnly } from "@/components/runtime-only";
import { getFooterPages, getMenus } from "@/lib/content/server";
import { t } from "@/lib/messages";
import { getSocialLinks } from "@/lib/settings/server";

/** The store's social profiles (D-77); nothing when none are set. */
async function FooterSocial() {
  const links = await getSocialLinks();
  if (!links.length) return null;
  return (
    <div className="mt-6">
      <h2 className="eyebrow mb-3 text-gold">{t.social.title}</h2>
      <SocialLinks links={links} tone="light" />
    </div>
  );
}

// Block-level and ~36px tall on a phone so a thumb finds them; the drawn
// underline stays under the text (content-box origin), not under the padding.
const LINK =
  "link-draw inline-block bg-origin-content py-1.5 text-cream/75 transition-colors hover:text-ivory lg:py-0.5";

/** Published pages staff put in the footer (M-45), then their footer links (D-58). */
async function FooterPages() {
  const [pages, menus] = await Promise.all([
    getFooterPages().catch(() => []),
    getMenus().catch(() => ({ header: [], footer: [] })),
  ]);
  if (!pages.length && !menus.footer.length) return null;
  return (
    <nav aria-label={t.footer.pages} className="col-span-2 sm:col-span-1">
      <h2 className="eyebrow mb-4 text-gold">{t.footer.pages}</h2>
      <ul className="space-y-1 text-sm">
        {pages.map((p) => (
          <li key={p.slug}>
            <Link href={`/${p.slug}`} className={LINK}>
              {p.title}
            </Link>
          </li>
        ))}
        {menus.footer.map((m) => (
          <li key={m.href}>
            <MenuLink item={m} className={LINK} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Column({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <nav aria-label={title}>
      <h2 className="eyebrow mb-4 text-gold">{title}</h2>
      <ul className="space-y-1 text-sm">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className={LINK}>
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The storefront footer: a melted chocolate edge over a cocoa block. */
export function SiteFooter() {
  const p = (path: string) => path;
  return (
    <footer className="mt-24 print:hidden">
      <div className="relative">
        {/* Chunk sits on the melted edge, waving goodbye. */}
        <div className="pointer-events-none absolute bottom-[55%] right-6 sm:right-16 [&_button]:pointer-events-auto">
          <Mascot
            mood="wave"
            size={84}
            say={t.delight.mascotFooter}
            sayAt="left"
            interactive
          />
        </div>
        <MeltedEdge className="text-cocoa" />
      </div>
      <div className="bg-cocoa text-cream">
        <div className="mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6">
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
            <div className="col-span-2 lg:col-span-1">
              <Link
                href={p("/")}
                className="font-display text-4xl font-semibold tracking-[0.18em] text-ivory"
              >
                {t.brand}
              </Link>
              <p className="mt-3 font-display text-xl italic text-gold">
                {t.tagline}
              </p>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-cream/70">
                {t.home.heroText}
              </p>
              <Suspense fallback={null}>
                <RuntimeOnly>
                  <FooterSocial />
                </RuntimeOnly>
              </Suspense>
            </div>
            <Column
              title={t.footer.shop}
              links={[
                { href: p("/shop"), label: t.shop.all },
                { href: p("/collections"), label: t.home.collections },
                { href: p("/blog"), label: t.blog.title },
                { href: p("/custom-orders"), label: t.inquiry.nav },
              ]}
            />
            <Column
              title={t.footer.help}
              links={[
                { href: p("/track"), label: t.nav.track },
                { href: p("/cart"), label: t.nav.cart },
                { href: p("/account/orders"), label: t.order.myOrders },
                {
                  href: p("/account/preferences"),
                  label: t.newsletter.preferences,
                },
              ]}
            />
            <Suspense fallback={null}>
              <RuntimeOnly>
                {/* Its own row on a phone, beside the others on a wide screen. */}
                <FooterPages />
              </RuntimeOnly>
            </Suspense>
          </div>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-ivory/15 pt-6 text-sm text-cream/70">
            <p>
              © {t.brand} · {t.footer.rights}
            </p>
            <ConsentSettingsButton />
          </div>
        </div>
      </div>
    </footer>
  );
}
