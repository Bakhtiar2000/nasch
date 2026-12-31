import Link from "next/link";
import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { BADGE_LABEL, PRODUCT_BADGES } from "@/lib/catalogue/badges";
import { getFacets, getProducts } from "@/lib/catalogue/server";
import {
  activeFilterCount,
  pageList,
  parseSearchParams,
  SORTS,
  toApiQuery,
  filterKey,
  toggleFilter,
  toUrlQuery,
  type ListParams,
} from "@/lib/catalogue/query";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MenuCloser } from "./filter-menu";
import { ProductGrid } from "./product-card";
import { t } from "@/lib/messages";

interface Scope {
  category?: string;
  collection?: string;
  featured?: boolean;
}

/**
 * The shop listing. Filters and sort are dropdowns along the top; every
 * choice inside them is a plain link — the URL is the state — so it renders
 * on the server, works without JavaScript and can be shared. It awaits
 * `searchParams` itself, inside the caller's <Suspense>.
 */
export async function Listing({
  basePath,
  scope,
  searchParams,
}: {
  basePath: string;
  scope: Scope;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseSearchParams(await searchParams);
  const query = toApiQuery(params, scope);
  const [result, facets] = await Promise.all([
    getProducts(query),
    getFacets(toApiQuery({ ...params, page: 1, sort: undefined }, scope)),
  ]);
  const href = (p: ListParams) => basePath + toUrlQuery(p);
  const { meta } = result;
  const active = activeFilterCount(params);
  const sort = params.sort ?? (params.q ? undefined : "featured");
  const n = (v: number) => formatNumber(v);

  // Chips for what is switched on, each a link that switches it off.
  const chips: { label: string; href: string }[] = [
    ...(params.inStock
      ? [
          {
            label: t.shop.inStockOnly,
            href: href({ ...params, inStock: undefined, page: 1 }),
          },
        ]
      : []),
    ...(params.badge
      ? [
          {
            label: BADGE_LABEL[params.badge],
            href: href({ ...params, badge: undefined, page: 1 }),
          },
        ]
      : []),
    ...Object.entries(params.filters).flatMap(([key, values]) => {
      const facet = facets?.attributes.find((a) => filterKey(a) === key);
      const free = key.startsWith("!");
      return values.map((v) => {
        const name = facet?.options.find((o) => o.value === v)?.label ?? v;
        return {
          label: free ? t.shop.freeFromChip.replace("{name}", name) : name,
          href: href(toggleFilter(params, key, v)),
        };
      });
    }),
  ];

  const from = (meta.pageNumber - 1) * meta.pageSize + 1;
  const to = Math.min(meta.totalCount, from + result.data.length - 1);

  return (
    <div>
      <MenuCloser />
      <div
        aria-label={t.shop.filters}
        role="group"
        className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto border-y border-biscuit/60 px-4 py-3 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        <span className="eyebrow me-1 hidden text-cocoa/60 sm:inline">
          {t.shop.filters}
        </span>
        <Dropdown
          label={t.shop.availability}
          count={params.inStock ? n(1) : undefined}
        >
          <Choice
            href={href({ ...params, inStock: undefined, page: 1 })}
            on={!params.inStock}
            label={t.shop.allAvailability}
          />
          <Choice
            href={href({ ...params, inStock: true, page: 1 })}
            on={!!params.inStock}
            label={t.shop.inStockOnly}
          />
        </Dropdown>
        <Dropdown label={t.shop.label} count={params.badge ? n(1) : undefined}>
          <Choice
            href={href({ ...params, badge: undefined, page: 1 })}
            on={!params.badge}
            label={t.shop.allLabels}
          />
          {PRODUCT_BADGES.map((b) => (
            <Choice
              key={b}
              href={href({ ...params, badge: b, page: 1 })}
              on={params.badge === b}
              label={BADGE_LABEL[b]}
            />
          ))}
        </Dropdown>
        {facets?.attributes.map((a) => {
          const key = filterKey(a);
          const picked = params.filters[key]?.length ?? 0;
          return (
            <Dropdown
              key={key}
              label={a.mode === "exclude" ? t.shop.freeFrom : a.name}
              count={picked ? n(picked) : undefined}
            >
              {a.options.map((o) => (
                <Choice
                  key={o.value}
                  href={href(toggleFilter(params, key, o.value))}
                  on={params.filters[key]?.includes(o.value) ?? false}
                  label={o.label}
                  count={n(o.count)}
                  multi
                />
              ))}
            </Dropdown>
          );
        })}
        <div className="shrink-0 sm:ms-auto">
          <Dropdown
            label={`${t.shop.sortBy}: ${sort ? t.shop.sort[sort as (typeof SORTS)[number]] : "—"}`}
            align="end"
          >
            {SORTS.filter((s) => s !== "featured" || !params.q).map((s) => (
              <Choice
                key={s}
                href={href({ ...params, sort: s, page: 1 })}
                on={sort === s}
                label={t.shop.sort[s]}
              />
            ))}
          </Dropdown>
        </div>
      </div>

      <div className="mb-8 mt-4 flex min-h-8 flex-wrap items-center gap-2">
        {chips.length ? (
          <>
            <span className="sr-only">{t.shop.activeFilters}</span>
            {chips.map((c) => (
              <Link
                key={c.href}
                href={c.href}
                prefetch={false}
                aria-label={t.shop.removeFilter.replace("{label}", c.label)}
                className="group inline-flex animate-pop-in items-center gap-1.5 rounded-full bg-cocoa px-3 py-1 text-sm text-ivory transition-colors hover:bg-burgundy"
              >
                {c.label}
                <X
                  aria-hidden
                  className="size-3.5 opacity-70 transition-transform duration-300 group-hover:rotate-90"
                />
              </Link>
            ))}
            {active ? (
              <Link
                href={href({ page: 1, q: params.q, filters: {} })}
                className="link-draw ms-1 text-sm text-burgundy"
              >
                {t.shop.clearFilters}
              </Link>
            ) : null}
          </>
        ) : null}
        <p className="ms-auto text-sm text-cocoa/70" aria-live="polite">
          {meta.totalCount
            ? t.shop.showing
                .replace("{from}", n(from))
                .replace("{to}", n(to))
                .replace("{total}", n(meta.totalCount))
            : `${n(0)} ${t.shop.products}`}
        </p>
      </div>

      <section aria-label={t.shop.products}>
        {result.data.length ? (
          <ProductGrid products={result.data} t={t} aboveFold morph />
        ) : (
          <p className="rounded-3xl border border-dashed border-biscuit p-12 text-center text-cocoa/70">
            {t.shop.noResults}
          </p>
        )}
      </section>

      {meta.totalPages > 1 ? (
        <nav
          aria-label={t.shop.page}
          className="mt-14 flex flex-wrap items-center justify-center gap-1.5 text-sm"
        >
          {meta.pageNumber > 1 ? (
            <Link
              rel="prev"
              href={href({ ...params, page: meta.pageNumber - 1 })}
              className={cn(PAGE, "gap-1 px-4")}
            >
              <ChevronLeft aria-hidden className="size-4" />
              {t.shop.previous}
            </Link>
          ) : null}
          {pageList(meta.pageNumber, meta.totalPages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} aria-hidden className="px-1 text-cocoa/50">
                …
              </span>
            ) : (
              <Link
                key={p}
                href={href({ ...params, page: p })}
                aria-current={p === meta.pageNumber ? "page" : undefined}
                aria-label={`${t.shop.page} ${n(p)} ${t.shop.of} ${n(meta.totalPages)}`}
                className={cn(
                  PAGE,
                  "w-10",
                  p === meta.pageNumber &&
                    "border-cocoa bg-cocoa text-ivory hover:bg-cocoa",
                )}
              >
                {n(p)}
              </Link>
            ),
          )}
          {meta.pageNumber < meta.totalPages ? (
            <Link
              rel="next"
              href={href({ ...params, page: meta.pageNumber + 1 })}
              className={cn(PAGE, "gap-1 px-4")}
            >
              {t.shop.next}
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

const PAGE =
  "inline-flex h-10 items-center justify-center rounded-full border border-biscuit/70 transition-colors hover:border-cocoa/40 hover:bg-biscuit/25";

/** A toolbar dropdown: a pill that opens a panel of choices. */
function Dropdown({
  label,
  count,
  align = "start",
  children,
}: {
  label: string;
  count?: string;
  align?: "start" | "end";
  children: React.ReactNode;
}) {
  return (
    <details data-menu className="group relative shrink-0">
      <summary className="inline-flex h-10 cursor-pointer list-none items-center gap-2 rounded-full border border-biscuit/80 bg-ivory px-4 text-sm font-medium text-cocoa transition-colors hover:border-cocoa/40 group-open:border-cocoa group-open:bg-cocoa group-open:text-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy [&::-webkit-details-marker]:hidden">
        {label}
        {count ? (
          <span className="inline-flex min-w-5 justify-center rounded-full bg-burgundy px-1.5 text-xs leading-5 text-ivory">
            {count}
          </span>
        ) : null}
        <ChevronDown
          aria-hidden
          className="size-4 transition-transform duration-300 group-open:rotate-180"
        />
      </summary>
      {/* Dims the page behind the phone's bottom sheet; a tap closes it (filter-menu.tsx). */}
      <div
        aria-hidden
        data-menu-backdrop
        className="fixed inset-0 z-40 animate-fade-in bg-cocoa/30 sm:hidden"
      />
      <div
        className={cn(
          "menu-panel z-50 overflow-y-auto border border-biscuit/60 bg-ivory p-1.5 shadow-lift",
          // A bottom sheet on a phone (the toolbar scrolls sideways there and
          // would clip a dropdown); a dropdown under its pill from sm up.
          "fixed inset-x-3 bottom-3 max-h-[60vh] rounded-3xl p-3 sm:absolute sm:inset-x-auto sm:bottom-auto sm:mt-2 sm:max-h-80 sm:w-64 sm:rounded-2xl sm:p-1.5",
          align === "end" ? "sm:end-0" : "sm:start-0",
        )}
      >
        {children}
      </div>
    </details>
  );
}

/** One choice in a dropdown: a link to the listing with it switched. */
function Choice({
  href,
  on,
  label,
  count,
  multi,
}: {
  href: string;
  on: boolean;
  label: string;
  count?: string;
  /** A checkbox-like choice (several can be on), rather than one-of. */
  multi?: boolean;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={on ? "true" : undefined}
      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-cocoa transition-colors hover:bg-biscuit/30"
    >
      <span
        aria-hidden
        className={cn(
          "flex size-4 shrink-0 items-center justify-center border transition-colors",
          multi ? "rounded" : "rounded-full",
          on ? "border-cocoa bg-cocoa text-ivory" : "border-biscuit bg-ivory",
        )}
      >
        {on ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      <span className="flex-1">{label}</span>
      {count ? <span className="text-xs text-cocoa/60">{count}</span> : null}
    </Link>
  );
}
