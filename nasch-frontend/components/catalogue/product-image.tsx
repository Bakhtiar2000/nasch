import Image from "next/image";
import { BRAND_ART } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * How soon a photo loads (D-63; measured in docs/WEB_VITALS.md):
 * - `lcp`: the page's largest paint (product photo, home banner) — preloaded
 *   from <head> at high priority;
 * - `high`: above the fold among several (the first cards of a listing on a
 *   phone) — not lazy, high priority;
 * - `eager`: probably above the fold on wider screens — not lazy;
 * - default: lazy, loaded as it nears the viewport.
 */
export type ImageLoad = "lcp" | "high" | "eager";

const LOAD = {
  lcp: { preload: true, fetchPriority: "high" },
  high: { loading: "eager", fetchPriority: "high" },
  eager: { loading: "eager" },
} as const;

/** A product photo, or — when there is none — a quiet brand tile (never a stock photo of something else). */
export function ProductImage({
  src,
  alt,
  className,
  sizes = "(min-width: 1024px) 25vw, 50vw",
  load,
}: {
  src: string | null;
  alt: string;
  className?: string;
  sizes?: string;
  load?: ImageLoad;
}) {
  return (
    <div
      className={cn(
        "relative aspect-square overflow-hidden bg-biscuit/30",
        className,
      )}
    >
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          {...(load ? LOAD[load] : {})}
          className="object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="flex h-full w-full items-center justify-center"
        >
          {/* The logo's poured "n" (D-88), quietly. */}
          <Image
            src={BRAND_ART.mark.src}
            width={BRAND_ART.mark.width}
            height={BRAND_ART.mark.height}
            alt=""
            unoptimized
            className="h-auto w-[45%] max-w-24 opacity-45"
          />
        </div>
      )}
    </div>
  );
}
