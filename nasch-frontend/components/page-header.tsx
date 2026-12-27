import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ChocolateDrip } from "@/components/brand/decor";
import { Breadcrumbs, type Crumb } from "@/components/breadcrumbs";
import { ProductImage } from "@/components/catalogue/product-image";
import { Mascot } from "@/components/delight/mascot";
import { RuntimeOnly } from "@/components/runtime-only";
import { getPageBanners } from "@/lib/content/server";
import type { PageBannerKey } from "@/lib/content/types";
import { cn } from "@/lib/utils";

const pageBanners = () =>
  getPageBanners().catch(
    () => ({}) as Awaited<ReturnType<typeof getPageBanners>>,
  );

/** The staff banner's picture behind the page's banner, when it has one. */
async function StaffBackdrop({ pageKey }: { pageKey: PageBannerKey }) {
  const b = (await pageBanners())[pageKey];
  if (!b?.imageUrl) return null;
  return (
    <>
      <ProductImage
        src={b.imageUrl}
        alt=""
        sizes="100vw"
        className="absolute inset-0 -z-10 aspect-auto h-full w-full motion-safe:animate-[kenburns_20s_ease-out_both]"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-linear-to-r from-cocoa via-cocoa/80 to-cocoa/25"
      />
    </>
  );
}

/** The staff banner's message and link, under the page's own words. */
async function StaffMessage({ pageKey }: { pageKey: PageBannerKey }) {
  const b = (await pageBanners())[pageKey];
  if (!b) return null;
  const body = (
    <>
      <span className="font-display text-xl font-semibold italic text-gold">
        {b.title}
      </span>
      {b.text ? <span className="text-ivory/85">{b.text}</span> : null}
      {b.cta && b.href ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-ivory">
          <span className="link-draw">{b.cta}</span>
          <ArrowRight
            aria-hidden
            className="size-4 transition-transform duration-300 group-hover:translate-x-1"
          />
        </span>
      ) : null}
    </>
  );
  const cls =
    "group mt-6 inline-flex max-w-2xl animate-pop-in flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl border border-gold/30 bg-ivory/5 px-5 py-3 backdrop-blur-sm transition-colors";
  return b.href ? (
    <Link
      href={b.href}
      className={cn(cls, "hover:border-gold/60 hover:bg-ivory/10")}
    >
      {body}
    </Link>
  ) : (
    <p className={cls}>{body}</p>
  );
}

/**
 * The banner at the top of a storefront page (D-74): a cocoa band, full
 * width, with the breadcrumb trail, an eyebrow, the page's h1 and a line of
 * text, and Chunk peeking up from the lower edge. Staff can add a picture and
 * a message to it per page (Content → Banners → "Top of a page"); without
 * one the band stands on its own. The page's title always stays the h1.
 */
export function PageHeader({
  eyebrow,
  title,
  text,
  crumbs,
  pageKey,
  image,
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  text?: string | null;
  /** The trail after Home; the last is this page. Also given to search engines. */
  crumbs?: Crumb[];
  /** Which staff banner this page takes, if any. */
  pageKey?: PageBannerKey;
  /** The page's own picture (a collection's), behind the text. */
  image?: string | null;
  /** Below the text (a campaign notice). */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn("full-bleed relative -mt-8 mb-10 sm:mb-12", className)}
    >
      <div className="relative isolate overflow-hidden bg-cocoa text-ivory">
        <div
          aria-hidden
          className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_85%_20%,color-mix(in_oklab,var(--brand-caramel)_32%,transparent),transparent_60%),radial-gradient(ellipse_at_5%_100%,color-mix(in_oklab,var(--brand-burgundy)_40%,transparent),transparent_55%)]"
        />
        {image ? (
          <>
            <ProductImage
              src={image}
              alt=""
              sizes="100vw"
              className="absolute inset-0 -z-10 aspect-auto h-full w-full"
            />
            <div
              aria-hidden
              className="absolute inset-0 -z-10 bg-linear-to-r from-cocoa via-cocoa/80 to-cocoa/25"
            />
          </>
        ) : pageKey ? (
          <Suspense fallback={null}>
            <RuntimeOnly>
              <StaffBackdrop pageKey={pageKey} />
            </RuntimeOnly>
          </Suspense>
        ) : null}

        <div className="stagger mx-auto max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pb-16 sm:pt-10 lg:pb-20">
          {crumbs ? (
            <Breadcrumbs items={crumbs} tone="light" jsonLd className="mb-6" />
          ) : null}
          <div className="max-w-3xl">
            {eyebrow ? (
              <p className="eyebrow mb-3 flex items-center gap-3 text-gold">
                <span aria-hidden className="h-px w-8 bg-gold" />
                {eyebrow}
              </p>
            ) : null}
            <h1
              className="text-balance font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl"
              style={{ "--i": 0 } as React.CSSProperties}
            >
              {title}
            </h1>
            {text ? (
              <p
                className="mt-4 max-w-2xl text-lg leading-relaxed text-ivory/85"
                style={{ "--i": 1 } as React.CSSProperties}
              >
                {text}
              </p>
            ) : null}
            {pageKey ? (
              <Suspense fallback={null}>
                <RuntimeOnly>
                  <StaffMessage pageKey={pageKey} />
                </RuntimeOnly>
              </Suspense>
            ) : null}
            {children}
          </div>
        </div>

        {/* Chunk peeks up from the band's lower edge now and then. */}
        <div className="pointer-events-none absolute bottom-0 end-6 hidden sm:block lg:end-16 [&_button]:pointer-events-auto">
          <Mascot
            mood="curious"
            size={92}
            interactive
            className="mascot-peek"
          />
        </div>
      </div>
      <ChocolateDrip className="-mt-px text-cocoa" />
    </header>
  );
}
