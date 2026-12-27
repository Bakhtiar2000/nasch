import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ChocolateDrip, FloatingChocolates } from "@/components/brand/decor";
import { ProductImage } from "@/components/catalogue/product-image";
import { Mascot } from "@/components/delight/mascot";
import { Button } from "@/components/ui/button";
import { read, type Settings } from "@/lib/content/home";
import type { PublicBanner } from "@/lib/content/types";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { HeroSlider } from "./hero-slider";
import { backgroundOf, Picture, TONE, TONES, type Tone } from "./parts";

/**
 * The hero (D-81). Its words and pictures come from the live hero banners;
 * the section's settings choose one of the preset designs. Without a banner
 * it shows the shop's standard welcome; without a picture, chocolate tones.
 */

export const HERO_LAYOUTS = [
  "classic",
  "full",
  "fixed",
  "splitRight",
  "splitLeft",
  "centered",
  "slider",
] as const;
type Layout = (typeof HERO_LAYOUTS)[number];

const HEIGHT = {
  tall: "min-h-[32rem] sm:min-h-[36rem] lg:min-h-[40rem]",
  medium: "min-h-[26rem] sm:min-h-[30rem] lg:min-h-[32rem]",
  short: "min-h-[20rem] sm:min-h-[24rem]",
};
type Height = keyof typeof HEIGHT;

interface Copy {
  title: string;
  text: string | null;
  cta: string | null;
  href: string | null;
  image: string | null;
}
const copyOf = (b: PublicBanner | null): Copy =>
  b
    ? {
        title: b.title,
        text: b.text,
        cta: b.cta,
        href: b.href,
        image: b.imageUrl,
      }
    : {
        title: t.home.heroTitle,
        text: t.home.heroText,
        cta: t.home.heroCta,
        href: "/shop",
        image: null,
      };

interface Opts {
  dark: boolean;
  customOrder: boolean;
  /** The page's one h1 (the first slide only). */
  h1: boolean;
  center?: boolean;
  /** Inside the slider: room at the bottom for its controls. */
  slider?: boolean;
  eyebrowClass: string;
}

const i = (n: number) => ({ "--i": n }) as React.CSSProperties;

function Words({ c, o }: { c: Copy; o: Opts }) {
  const H = o.h1 ? "h1" : "h2";
  return (
    <div className={cn("stagger max-w-2xl", o.center && "mx-auto text-center")}>
      <p
        className={cn(
          "eyebrow flex items-center gap-3",
          o.eyebrowClass,
          o.center && "justify-center",
        )}
        style={i(0)}
      >
        <span aria-hidden className="h-px w-10 bg-current" />
        {t.home.heroEyebrow}
      </p>
      <H
        className="mt-5 text-balance font-display text-5xl font-normal leading-[1.02] tracking-tight sm:text-7xl lg:text-[5.25rem]"
        style={i(0)}
      >
        {c.title}
      </H>
      {c.text ? (
        <p
          className={cn(
            "mt-6 max-w-xl text-lg leading-relaxed",
            o.dark ? "text-ivory/85" : "text-cocoa/80",
            o.center && "mx-auto",
          )}
          style={i(1)}
        >
          {c.text}
        </p>
      ) : null}
      {(c.cta && c.href) || o.customOrder ? (
        <div
          className={cn(
            "mt-10 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap",
            o.center && "sm:justify-center",
          )}
          style={i(2)}
        >
          {c.cta && c.href ? (
            <Button
              asChild
              size="lg"
              variant={o.dark ? "light" : "primary"}
              className="group max-sm:px-4"
            >
              <Link href={c.href}>
                {c.cta}
                <ArrowRight
                  aria-hidden
                  className="size-4 transition-transform duration-300 group-hover:translate-x-0.5"
                />
              </Link>
            </Button>
          ) : null}
          {o.customOrder ? (
            <Button
              asChild
              size="lg"
              variant={o.dark ? "outline-light" : "outline"}
              className="max-sm:px-4"
            >
              <Link href="/custom-orders">{t.inquiry.nav}</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Chunk waving from the hero's lower corner. */
function HeroMascot({ big }: { big?: boolean }) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute bottom-2 end-4 z-10 sm:bottom-4 sm:end-6 [&_.mascot-art]:h-auto [&>*]:pointer-events-auto",
        big
          ? "lg:bottom-auto lg:end-10 lg:top-1/2 lg:-translate-y-1/2 xl:end-20 [&_.mascot-art]:w-[4.75rem] sm:[&_.mascot-art]:w-24 lg:[&_.mascot-art]:w-56 max-lg:[&_.mascot-bubble]:hidden"
          : "[&_.mascot-art]:w-[4.5rem] sm:[&_.mascot-art]:w-28 [&_.mascot-bubble]:hidden",
      )}
    >
      <Mascot
        mood="wave"
        size={224}
        say={t.delight.mascotHello}
        sayAt="top"
        interactive
        className="mascot-enter"
      />
    </div>
  );
}

/** The original cocoa hero, with the picture (if any) behind its words. */
function Classic({ c, o, height }: { c: Copy; o: Opts; height: Height }) {
  return (
    <div className="relative isolate overflow-hidden bg-cocoa text-ivory">
      {c.image ? (
        <>
          <ProductImage
            src={c.image}
            alt=""
            load={o.h1 ? "lcp" : undefined}
            sizes="100vw"
            className="absolute inset-0 -z-10 aspect-auto h-full w-full motion-safe:animate-[kenburns_20s_ease-out_both]"
          />
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-linear-to-r from-cocoa via-cocoa/75 to-cocoa/10"
          />
          <div
            aria-hidden
            className="absolute inset-x-0 bottom-0 -z-10 h-28 bg-linear-to-t from-cocoa to-transparent"
          />
        </>
      ) : (
        <>
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_30%,color-mix(in_oklab,var(--brand-caramel)_35%,transparent),transparent_60%),radial-gradient(ellipse_at_10%_90%,color-mix(in_oklab,var(--brand-burgundy)_45%,transparent),transparent_55%)]"
          />
          <FloatingChocolates className="hidden md:block" />
        </>
      )}
      <div
        className={cn(
          "relative mx-auto flex max-w-7xl flex-col justify-center px-4 pb-20 pt-12 sm:px-6 sm:pb-24 sm:pt-16",
          HEIGHT[height],
        )}
      >
        <Words c={c} o={o} />
      </div>
    </div>
  );
}

/** A picture filling the hero, words over its darker side. */
function OverPicture({
  c,
  o,
  height,
  fixed,
}: {
  c: Copy;
  o: Opts;
  height: Height;
  fixed?: boolean;
}) {
  return (
    <div className="relative isolate overflow-hidden bg-cocoa text-ivory">
      {c.image ? (
        fixed ? (
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-cover bg-center md:bg-fixed"
            style={{ backgroundImage: backgroundOf(c.image) }}
          />
        ) : (
          <ProductImage
            src={c.image}
            alt=""
            load={o.h1 ? "lcp" : undefined}
            sizes="100vw"
            className="absolute inset-0 -z-10 aspect-auto h-full w-full"
          />
        )
      ) : (
        <>
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_70%_35%,color-mix(in_oklab,var(--brand-caramel)_40%,transparent),transparent_60%),radial-gradient(ellipse_at_15%_85%,color-mix(in_oklab,var(--brand-burgundy)_50%,transparent),transparent_55%)]"
          />
          <FloatingChocolates className="hidden md:block" />
        </>
      )}
      <div
        aria-hidden
        className={cn(
          "absolute inset-0 -z-10",
          o.center
            ? "bg-cocoa/55"
            : "bg-linear-to-r from-cocoa/90 via-cocoa/55 to-cocoa/5",
        )}
      />
      <div
        className={cn(
          "relative mx-auto flex max-w-7xl flex-col justify-center px-4 py-16 sm:px-6 lg:px-8",
          o.slider && "pb-28 sm:pb-32",
          HEIGHT[height],
        )}
      >
        <Words c={c} o={o} />
      </div>
    </div>
  );
}

/** Half picture, half words on a colour. */
function Split({
  c,
  o,
  height,
  pictureRight,
  tone,
}: {
  c: Copy;
  o: Opts;
  height: Height;
  pictureRight: boolean;
  tone: Tone;
}) {
  return (
    <div className={cn("grid lg:grid-cols-2", TONE[tone].band)}>
      <div
        className={cn(
          "relative min-h-72 sm:min-h-96",
          pictureRight && "lg:order-2",
        )}
      >
        <Picture
          src={c.image}
          load={o.h1 ? "lcp" : undefined}
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="absolute inset-0 h-full w-full"
        />
      </div>
      <div
        className={cn(
          "flex items-center px-6 py-16 sm:px-12 lg:px-16 xl:px-20",
          HEIGHT[height],
        )}
      >
        <Words c={c} o={o} />
      </div>
    </div>
  );
}

export function HomeHero({
  settings,
  heroes,
  first,
}: {
  settings: Settings;
  heroes: PublicBanner[];
  /** At the very top it tucks under the header's spacing. */
  first: boolean;
}) {
  const r = read(settings);
  const layout: Layout = r.pick("layout", HERO_LAYOUTS, "classic");
  const height = r.pick("height", ["tall", "medium", "short"] as const, "tall");
  const tone = r.pick("tone", TONES, "burgundy");
  const mascot = r.bool("showMascot", true);
  const customOrder = r.bool("showCustomOrder", true);

  const panel = (
    b: PublicBanner | null,
    h1: boolean,
    as: Layout,
    slider = false,
  ) => {
    const c = copyOf(b);
    const dark = as.startsWith("split") ? TONE[tone].dark : true;
    const o: Opts = {
      dark,
      customOrder,
      h1,
      center: as === "centered",
      slider,
      eyebrowClass: dark ? "text-gold" : "text-burgundy",
    };
    switch (as) {
      case "full":
      case "slider":
        return <OverPicture c={c} o={o} height={height} />;
      case "fixed":
        return <OverPicture c={c} o={o} height={height} fixed />;
      case "centered":
        return <OverPicture c={c} o={o} height={height} />;
      case "splitRight":
      case "splitLeft":
        return (
          <Split
            c={c}
            o={o}
            height={height}
            tone={tone}
            pictureRight={as === "splitRight"}
          />
        );
      default:
        return <Classic c={c} o={o} height={height} />;
    }
  };

  const body =
    layout === "slider" && heroes.length > 1 ? (
      <HeroSlider
        interval={r.num("interval", 6, 3, 15)}
        label={t.home.heroSlides}
        slides={heroes.map((b, n) => (
          <div key={b.id}>{panel(b, n === 0, "full", true)}</div>
        ))}
      />
    ) : (
      panel(heroes[0] ?? null, true, layout === "slider" ? "full" : layout)
    );

  return (
    <section
      aria-label={t.home.heroLabel}
      className={cn("full-bleed relative", first && "-mt-8")}
    >
      <div className="relative">
        {body}
        {mascot ? <HeroMascot big={layout === "classic"} /> : null}
      </div>
      {layout === "classic" ? (
        <ChocolateDrip className="-mt-px text-cocoa" />
      ) : null}
    </section>
  );
}
