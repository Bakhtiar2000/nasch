import Link from "next/link";
import { getFacets, getProducts } from "@/lib/catalogue/server";
import {
  activeFilterCount,
  parseSearchParams,
  SORTS,
  toApiQuery,
  toggleFilter,
  toUrlQuery,
  type ListParams,
} from "@/lib/catalogue/query";
import { formatNumber } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { ProductGrid } from "./product-card";

interface Scope {
  category?: string;
  collection?: string;
  featured?: boolean;
}

/**
 * The shop listing. Filters, sort and paging are plain links — the URL is the
 * state — so it renders on the server, works without JavaScript and can be
 * shared. It awaits `searchParams` itself, inside the caller's <Suspense>.
 */
export async function Listing({
  basePath,
  scope,
  locale,
  searchParams,
}: {
  basePath: string;
  scope: Scope;
  locale: Locale;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = getMessages(locale);
  const params = parseSearchParams(await searchParams);
  const query = toApiQuery(params, scope);
  const [result, facets] = await Promise.all([
    getProducts(query, locale),
    getFacets(
      toApiQuery({ ...params, page: 1, sort: undefined }, scope),
      locale,
    ),
  ]);
  const href = (p: ListParams) => localePath(locale, basePath) + toUrlQuery(p);
  const { meta } = result;
  const active = activeFilterCount(params);

  const filters = (
    <div className="space-y-6">
      <FilterLink
        href={href({
          ...params,
          inStock: params.inStock ? undefined : true,
          page: 1,
        })}
        on={!!params.inStock}
        label={t.shop.inStockOnly}
      />
      {facets?.attributes.map((a) => (
        <fieldset key={a.key} className="space-y-1">
          <legend className="mb-1 text-sm font-medium text-cocoa">
            {a.name}
          </legend>
          {a.options.map((o) => {
            const on = params.filters[a.key]?.includes(o.value) ?? false;
            return (
              <FilterLink
                key={o.value}
                href={href(toggleFilter(params, a.key, o.value))}
                on={on}
                label={o.label}
                count={formatNumber(o.count, locale)}
              />
            );
          })}
        </fieldset>
      ))}
      {active ? (
        <Link
          href={href({ page: 1, q: params.q, filters: {} })}
          className="inline-block text-sm text-burgundy underline-offset-4 hover:underline"
        >
          {t.shop.clearFilters}
        </Link>
      ) : null}
    </div>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
      <aside aria-label={t.shop.filters}>
        <details className="lg:hidden" open={active > 0 || undefined}>
          <summary className="cursor-pointer list-none rounded-md border border-biscuit px-4 py-2 font-medium">
            {t.shop.filters}
            {active ? ` (${formatNumber(active, locale)})` : ""}
          </summary>
          <div className="mt-4">{filters}</div>
        </details>
        <div className="hidden lg:block">
          <div className="mb-4 font-medium">{t.shop.filters}</div>
          {filters}
        </div>
      </aside>

      <section aria-live="polite">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-cocoa/70">
            {formatNumber(meta.totalCount, locale)} {t.shop.products}
          </p>
          <nav
            aria-label={t.shop.sortBy}
            className="flex flex-wrap items-center gap-1 text-sm"
          >
            <span className="mr-1 text-cocoa/70">{t.shop.sortBy}:</span>
            {SORTS.filter((s) => s !== "featured" || !params.q).map((s) => (
              <Link
                key={s}
                href={href({ ...params, sort: s, page: 1 })}
                aria-current={
                  (params.sort ?? (params.q ? undefined : "featured")) === s
                    ? "true"
                    : undefined
                }
                className={cn(
                  "rounded-full border px-3 py-1",
                  (params.sort ?? (params.q ? undefined : "featured")) === s
                    ? "border-cocoa bg-cocoa text-ivory"
                    : "border-biscuit hover:bg-biscuit/30",
                )}
              >
                {t.shop.sort[s]}
              </Link>
            ))}
          </nav>
        </div>

        {result.data.length ? (
          <ProductGrid products={result.data} locale={locale} t={t} aboveFold />
        ) : (
          <p className="rounded-lg border border-dashed border-biscuit p-10 text-center text-cocoa/70">
            {t.shop.noResults}
          </p>
        )}

        {meta.totalPages > 1 ? (
          <nav
            aria-label={t.shop.page}
            className="mt-10 flex items-center justify-center gap-4 text-sm"
          >
            {meta.pageNumber > 1 ? (
              <Link
                rel="prev"
                className="rounded-md border border-biscuit px-4 py-2 hover:bg-biscuit/30"
                href={href({ ...params, page: meta.pageNumber - 1 })}
              >
                {t.shop.previous}
              </Link>
            ) : null}
            <span>
              {t.shop.page} {formatNumber(meta.pageNumber, locale)} {t.shop.of}{" "}
              {formatNumber(meta.totalPages, locale)}
            </span>
            {meta.pageNumber < meta.totalPages ? (
              <Link
                rel="next"
                className="rounded-md border border-biscuit px-4 py-2 hover:bg-biscuit/30"
                href={href({ ...params, page: meta.pageNumber + 1 })}
              >
                {t.shop.next}
              </Link>
            ) : null}
          </nav>
        ) : null}
      </section>
    </div>
  );
}

function FilterLink({
  href,
  on,
  label,
  count,
}: {
  href: string;
  on: boolean;
  label: string;
  count?: string;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={on ? "true" : undefined}
      className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-biscuit/30"
    >
      <span
        aria-hidden
        className={cn(
          "flex size-4 items-center justify-center rounded border text-[10px] leading-none",
          on ? "border-cocoa bg-cocoa text-ivory" : "border-biscuit bg-ivory",
        )}
      >
        {on ? "✓" : ""}
      </span>
      <span className="flex-1">{label}</span>
      {count ? <span className="text-cocoa/60">{count}</span> : null}
    </Link>
  );
}
