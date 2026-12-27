import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";

export interface Crumb {
  label: string;
  /** Every crumb has its address; the last is the page itself, shown as text. */
  href: string;
}

/**
 * Where a page sits: Home › … › this page. The last crumb is the current page
 * (not a link). With `jsonLd`, search engines get the same trail
 * (schema.org BreadcrumbList).
 */
export function Breadcrumbs({
  items,
  tone = "dark",
  jsonLd,
  className,
}: {
  items: Crumb[];
  /** "light" on dark banners. */
  tone?: "dark" | "light";
  jsonLd?: boolean;
  className?: string;
}) {
  const trail = [{ label: t.nav.home, href: "/" }, ...items];
  const link =
    tone === "light"
      ? "text-ivory/75 hover:text-ivory"
      : "text-cocoa/70 hover:text-cocoa";
  return (
    <>
      <nav aria-label={t.shop.breadcrumb} className={cn("text-sm", className)}>
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          {trail.map((c, i) => {
            const last = i === trail.length - 1;
            return (
              <li
                key={`${c.href}-${i}`}
                className="crumb flex items-center gap-1.5"
                style={{ "--i": i } as React.CSSProperties}
              >
                {i > 0 ? (
                  <ChevronRight
                    aria-hidden
                    className={cn(
                      "size-3.5 shrink-0",
                      tone === "light" ? "text-gold" : "text-caramel",
                    )}
                  />
                ) : null}
                {last ? (
                  <span
                    aria-current="page"
                    className={cn(
                      "line-clamp-1 font-medium",
                      tone === "light" ? "text-ivory" : "text-cocoa",
                    )}
                  >
                    {c.label}
                  </span>
                ) : (
                  <Link
                    href={c.href}
                    className={cn(
                      "group inline-flex items-center gap-1 transition-colors",
                      link,
                    )}
                  >
                    {i === 0 ? (
                      <Home
                        aria-hidden
                        className="size-3.5 transition-transform duration-300 group-hover:-translate-y-px"
                      />
                    ) : null}
                    <span className="link-draw">{c.label}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdScript(
              breadcrumbJsonLd(
                trail.map((c) => ({ name: c.label, path: c.href })),
              ),
            ),
          }}
        />
      ) : null}
    </>
  );
}
