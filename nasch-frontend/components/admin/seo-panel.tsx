"use client";

import { useSyncExternalStore } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import {
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
  clip,
  pageTitle,
  seoAdvice,
} from "@/lib/admin/seo-check";

/** The console runs on the storefront's own origin, so its host is the shop's. */
const noop = () => () => {};
const useHost = () =>
  useSyncExternalStore(
    noop,
    () => window.location.host,
    () => "",
  );

/**
 * How a page will look in search results and when its link is shared, with
 * plain advice on title, description and photos, and the switch that keeps
 * it out of search engines (D-84). Advice only: it never blocks a save.
 */
export function SeoPanel({
  id,
  title,
  description,
  path,
  imageUrl,
  imageAlts,
  noindex,
  onNoindexChange,
}: {
  id: string;
  title: string;
  description: string;
  /** Site path of the page, e.g. /product/velvet-dark; null until saved. */
  path: string | null;
  imageUrl?: string | null;
  imageAlts?: string[];
  noindex: boolean;
  onNoindexChange: (v: boolean) => void;
}) {
  const host = useHost();
  const advice = seoAdvice({ title, description, imageAlts, noindex });
  const shownTitle = clip(pageTitle(title), SEO_TITLE_MAX + 3);
  const shownDescription = description.trim()
    ? clip(description, SEO_DESCRIPTION_MAX)
    : "Search engines will choose text from the page.";
  const crumbs = path ? path.split("/").filter(Boolean).join(" › ") : "";

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-5"
    >
      <h2 id={`${id}-title`} className="font-medium">
        Search and sharing
      </h2>

      <div className="grid gap-4 lg:grid-cols-2">
        <figure className="space-y-1 rounded-md border border-biscuit/70 bg-cream/60 p-4">
          <figcaption className="text-xs font-medium uppercase tracking-wide text-cocoa/70">
            Search result
          </figcaption>
          <p className="truncate text-sm text-cocoa/80">
            {host || "your-shop"}
            {crumbs ? ` › ${crumbs}` : " › (saved address)"}
          </p>
          <p className="text-lg leading-snug text-burgundy">{shownTitle}</p>
          <p className="text-sm leading-relaxed text-cocoa/80">
            {shownDescription}
          </p>
        </figure>

        <figure className="overflow-hidden rounded-md border border-biscuit/70 bg-cream/60">
          <figcaption className="px-4 pt-3 text-xs font-medium uppercase tracking-wide text-cocoa/70">
            Shared link
          </figcaption>
          <div className="mt-2 aspect-[1200/630] bg-biscuit/40">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" className="size-full object-cover" />
            ) : (
              <p className="grid size-full place-items-center px-4 text-center text-sm text-cocoa/70">
                The shop’s standard picture is used
              </p>
            )}
          </div>
          <div className="space-y-0.5 px-4 py-3">
            <p className="text-xs uppercase text-cocoa/70">{host}</p>
            <p className="font-medium">{title.trim() || pageTitle("")}</p>
            <p className="line-clamp-2 text-sm text-cocoa/80">
              {description.trim()}
            </p>
          </div>
        </figure>
      </div>

      <ul className="space-y-1.5 text-sm" aria-label="Search advice">
        {advice.map((a) => (
          <li key={a.text} className="flex items-start gap-2">
            {a.level === "ok" ? (
              <CheckCircle2
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-sage"
              />
            ) : (
              <AlertTriangle
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-burgundy"
              />
            )}
            <span>
              <span className="sr-only">
                {a.level === "ok" ? "Good: " : "Check: "}
              </span>
              {a.text}
            </span>
          </li>
        ))}
      </ul>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={noindex}
          onChange={(e) => onNoindexChange(e.target.checked)}
          className="mt-0.5 size-4 accent-cocoa"
        />
        <span>
          Hide from search engines
          <span className="block text-xs text-cocoa/70">
            For pages meant only for people you send the link to. It still opens
            by its address.
          </span>
        </span>
      </label>
    </section>
  );
}
