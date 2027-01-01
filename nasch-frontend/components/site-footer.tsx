import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { MeltedEdge } from "@/components/brand/decor";
import { ConsentSettingsButton } from "@/components/consent-banner";
import { SocialLinks } from "@/components/brand/social-icons";
import { MenuLink } from "@/components/content/menu-link";
import { Mascot } from "@/components/delight/mascot";
import { FooterHello } from "@/components/footer-hello";
import { RuntimeOnly } from "@/components/runtime-only";
import { BRAND_ART } from "@/lib/brand";
import { getFooterPages, getMenus } from "@/lib/content/server";
import { t } from "@/lib/messages";
import { daysLabel } from "@/lib/opening-hours";
import { getShopLocation, getSocialLinks } from "@/lib/settings/server";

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

/**
 * The shop customers can visit (D-87), as the home page's structured data
 * describes it; nothing until staff set its address.
 */
async function FooterShop() {
  const shop = await getShopLocation();
  if (!shop) return null;
  return (
    <div className="mt-6 text-sm text-cream/75">
      <h2 className="eyebrow mb-3 text-gold">{t.footer.visit}</h2>
      <address className="not-italic leading-relaxed">
        {shop.streetAddress}
        <br />
        {shop.city}
        {shop.postalCode ? ` ${shop.postalCode}` : ""}
      </address>
      {shop.hours ? (
        <dl className="mt-3 space-y-0.5" aria-label={t.footer.hours}>
          {shop.hours.map((g) => (
            <div
              key={`${g.from}-${g.to}-${g.opens}`}
              className="flex flex-wrap gap-x-2"
            >
              <dt>{daysLabel(g)}</dt>
              <dd className="text-cream">
                {g.opens}–{g.closes}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {shop.mapUrl ? (
        <a
          href={shop.mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`${LINK} mt-2`}
        >
          {t.footer.directions}
        </a>
      ) : null}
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
      <MeltedEdge className="text-cocoa" />
      <div className="bg-cocoa text-cream">
        <div className="mx-auto max-w-7xl px-4 pb-1 pt-12 sm:px-6">
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
            <div className="col-span-2 lg:col-span-1">
              <Link
                href={p("/")}
                className="inline-block rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
              >
                <Image
                  src={BRAND_ART.logoDark.src}
                  width={BRAND_ART.logoDark.width}
                  height={BRAND_ART.logoDark.height}
                  alt={t.brand}
                  unoptimized
                  className="h-auto w-56"
                />
              </Link>
              <p className="mt-3 font-display text-xl italic text-gold">
                {t.tagline}
              </p>
              <Suspense fallback={null}>
                <RuntimeOnly>
                  <FooterShop />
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
          {/* Coco stands on the rule above the copyright, waving goodbye (D-106),
              kept in from the right edge so the floating WhatsApp button never
              covers him. His card with the store's phone, email and WhatsApp
              (D-113) floats over the links beside him and takes no room.
              On the home page the guide lands here instead (D-107). */}
          <div className="relative mt-24 flex flex-wrap items-center justify-between gap-4 border-t border-ivory/15 py-3 text-sm text-cream/70 lg:mt-10">
            <div
              data-guide-seat="footer"
              className="absolute bottom-full inset-e-20 flex sm:inset-e-24"
            >
              <Mascot mood="wave" size={72} interactive />
              <Suspense fallback={null}>
                <RuntimeOnly>
                  <FooterHello />
                </RuntimeOnly>
              </Suspense>
            </div>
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
