import Link from "next/link";
import { getImageProps } from "next/image";
import { ArrowRight } from "lucide-react";
import {
  ProductImage,
  type ImageLoad,
} from "@/components/catalogue/product-image";
import { cn } from "@/lib/utils";

/**
 * Shared pieces of the homepage sections (D-81): colour bands, headings in
 * the large light serif, the small underlined capital links, and pictures
 * that fall back to a quiet chocolate placeholder when staff have not added
 * one yet.
 */

export const TONES = [
  "ivory",
  "cream",
  "biscuit",
  "burgundy",
  "cocoa",
] as const;
export type Tone = (typeof TONES)[number];

export const TONE: Record<
  Tone,
  { band: string; eyebrow: string; muted: string; dark: boolean }
> = {
  ivory: {
    band: "bg-ivory text-cocoa",
    eyebrow: "text-burgundy",
    muted: "text-cocoa/75",
    dark: false,
  },
  cream: {
    band: "bg-cream text-cocoa",
    eyebrow: "text-burgundy",
    muted: "text-cocoa/75",
    dark: false,
  },
  biscuit: {
    band: "bg-biscuit/45 text-cocoa",
    eyebrow: "text-burgundy",
    muted: "text-cocoa/80",
    dark: false,
  },
  burgundy: {
    band: "bg-burgundy text-ivory",
    eyebrow: "text-gold",
    muted: "text-ivory/85",
    dark: true,
  },
  cocoa: {
    band: "bg-cocoa text-ivory",
    eyebrow: "text-gold",
    muted: "text-ivory/85",
    dark: true,
  },
};

/** The space between sections, the same everywhere on the page. */
export const GAP = "mt-16 sm:mt-24";

/** A same-origin, resized address for a picture used as a CSS background. */
export function backgroundOf(src: string, width = 1920): string {
  const { props } = getImageProps({ src, alt: "", width, height: width });
  return `url("${props.src}")`;
}

/** No picture yet: chocolate tones and a faint square of chocolate, never a stock photo. */
export function Placeholder({
  className,
  glyph = true,
}: {
  className?: string;
  /** Off where words sit on top of it. */
  glyph?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative isolate flex items-center justify-center overflow-hidden bg-cocoa",
        className,
      )}
    >
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_30%_20%,color-mix(in_oklab,var(--brand-caramel)_45%,transparent),transparent_60%),radial-gradient(ellipse_at_80%_90%,color-mix(in_oklab,var(--brand-burgundy)_55%,transparent),transparent_55%)]" />
      {glyph ? (
        <svg
          viewBox="0 0 60 80"
          className="w-[18%] min-w-10 max-w-24 text-caramel/35"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="2" y="2" width="56" height="76" rx="6" />
          {[2, 27, 52].map((y) =>
            [2, 30].map((x) => (
              <rect
                key={`${x}-${y}`}
                x={x + 4}
                y={y + 4}
                width="20"
                height="17"
                rx="3"
              />
            )),
          )}
        </svg>
      ) : null}
    </div>
  );
}

/** A staff picture, or the placeholder in the same box. */
export function Picture({
  src,
  alt = "",
  className,
  sizes,
  load,
}: {
  src: string | null;
  alt?: string;
  className?: string;
  sizes?: string;
  load?: ImageLoad;
}) {
  if (!src) return <Placeholder className={className} />;
  return (
    <ProductImage
      src={src}
      alt={alt}
      sizes={sizes}
      load={load}
      className={cn("aspect-auto", className)}
    />
  );
}

/** The small capital link with a line under it ("EXPLORE GIFTS →"). */
export function TextLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-3 border-b border-current pb-1.5 text-xs font-semibold uppercase tracking-[0.2em] transition-[gap,opacity] duration-300 hover:gap-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current",
        className,
      )}
    >
      {children}
      <ArrowRight aria-hidden className="size-3.5" />
    </Link>
  );
}

/** A section's heading: eyebrow, the title in the light serif, an italic second line. */
export function Heading({
  id,
  eyebrow,
  title,
  accent,
  action,
  center,
  eyebrowClass = "text-burgundy",
  className,
  as: H = "h2",
}: {
  id: string;
  eyebrow?: string | null;
  title: string;
  accent?: string | null;
  action?: React.ReactNode;
  center?: boolean;
  eyebrowClass?: string;
  className?: string;
  as?: "h1" | "h2";
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap gap-x-8 gap-y-5",
        center
          ? "flex-col items-center text-center"
          : "items-end justify-between",
        className,
      )}
    >
      <div className={center ? "max-w-3xl" : "max-w-3xl"}>
        {eyebrow ? (
          <p className={cn("eyebrow mb-4", eyebrowClass)}>{eyebrow}</p>
        ) : null}
        <H
          id={id}
          className="text-balance font-display text-4xl font-normal leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl"
        >
          {title}
          {accent ? <span className="block italic">{accent}</span> : null}
        </H>
      </div>
      {action}
    </div>
  );
}

/** A full-width coloured band with the page's column inside. */
export function Band({
  tone,
  labelledBy,
  className,
  inner,
  children,
}: {
  tone: Tone;
  labelledBy: string;
  className?: string;
  inner?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={cn("full-bleed", GAP, TONE[tone].band, className)}
    >
      <div
        className={cn(
          "mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8",
          inner,
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** Words staff typed with line breaks, as paragraphs. */
export function Paragraphs({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4 leading-relaxed", className)}>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className="whitespace-pre-line">
          {p}
        </p>
      ))}
    </div>
  );
}
