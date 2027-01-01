"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loading } from "@/components/ui/loading";
import { Select } from "@/components/ui/select";
import { SortHeader } from "@/components/ui/sort-header";
import {
  bulkNotice,
  count,
  stillPicked,
  toggleAll,
  toggleId,
} from "@/lib/admin/bulk";
import { pageOf } from "@/lib/admin/order-filters";
import { formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import {
  useAdminProductsQuery,
  useArchiveProductMutation,
  useBulkProductStatusMutation,
} from "@/lib/store/admin-api";
import { useAppSelector } from "@/lib/store/hooks";
import { toast } from "@/lib/toast";
import { useDebouncedCallback, useUrlState } from "@/lib/use-url-state";
import { siteConfig } from "@/site.config";
import { BADGE_LABEL, orderBadges } from "@/lib/catalogue/badges";

const tone = { ACTIVE: "good", DRAFT: "neutral", ARCHIVED: "bad" } as const;
type Status = keyof typeof tone;

const SORTS = {
  newest: "Newest first",
  oldest: "Oldest first",
  updated: "Recently edited",
  name: "Name, A to Z",
} as const;

/** The list's address parameters (D-109). */
const URL_DEFAULTS = { q: "", status: "", sort: "newest", page: "1" };

export function ProductList() {
  const user = useAppSelector((s) => s.auth.user);
  const [url, setUrl] = useUrlState(URL_DEFAULTS);
  const page = pageOf(url.page);
  const sort = url.sort in SORTS ? url.sort : "newest";
  const [q, setQ] = useState(url.q);
  const search = useDebouncedCallback((term: string) =>
    setUrl({ q: term.trim(), page: "1" }),
  );
  const { data, isLoading, isFetching, error } = useAdminProductsQuery({
    page,
    q: url.q || undefined,
    status: url.status || undefined,
    sort,
  });
  const [archive] = useArchiveProductMutation();
  const [bulk, bulkState] = useBulkProductStatusMutation();
  const manage = can(user, "products.manage");
  const [picked, setPicked] = useState<string[]>([]);
  const rows = data?.data ?? [];
  /** Puts products back where they were, one request per earlier status. */
  const restore = async (before: { id: string; status: Status }[]) => {
    const by = new Map<Status, string[]>();
    for (const b of before)
      by.set(b.status, [...(by.get(b.status) ?? []), b.id]);
    try {
      for (const [status, ids] of by)
        bulkNotice(await bulk({ ids, status }).unwrap());
    } catch {
      // The notice says why (D-110).
    }
  };

  const archiveOne = async (id: string, name: string, was: Status) => {
    try {
      const r = await archive(id).unwrap();
      toast(r.message ?? `Archived “${name}”`, "success", {
        label: "Undo",
        run: () => void restore([{ id, status: was }]),
      });
    } catch {
      // The notice says why (D-110).
    }
  };

  const applyBulk = async (status: Status) => {
    const before = picked.map((id) => ({
      id,
      status: (rows.find((p) => p.id === id)?.status ?? "DRAFT") as Status,
    }));
    try {
      const r = await bulk({ ids: picked, status }).unwrap();
      const changed = before.filter((b) =>
        r.results.some((x) => x.id === b.id && x.ok),
      );
      bulkNotice(
        r,
        changed.length
          ? { label: "Undo", run: () => void restore(changed) }
          : undefined,
      );
      setPicked(stillPicked(r));
    } catch {
      // The notice says why (D-110).
    }
  };

  const pageIds = rows.map((p) => p.id);
  const allPicked =
    pageIds.length > 0 && pageIds.every((id) => picked.includes(id));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Products</h1>
        {manage ? (
          <Button asChild>
            <Link href="/admin/products/new">New product</Link>
          </Button>
        ) : null}
      </div>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setUrl({ q: q.trim(), page: "1" });
        }}
      >
        <Input
          type="search"
          aria-label="Search products"
          placeholder="Search by name or SKU"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            search(e.target.value);
          }}
          className="max-w-xs"
        />
        <Select
          aria-label="Status"
          value={url.status}
          onChange={(e) => setUrl({ status: e.target.value, page: "1" })}
          className="w-40"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
        <Select
          aria-label="Sort"
          value={sort}
          onChange={(e) => setUrl({ sort: e.target.value, page: "1" })}
          className="w-44"
        >
          {Object.entries(SORTS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </form>

      {manage && picked.length > 0 ? (
        <div
          role="group"
          aria-label="Selected products"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-biscuit bg-ivory p-3 text-sm"
        >
          <span className="me-2">
            {count(picked.length, "product")} selected
          </span>
          <Button
            size="sm"
            disabled={bulkState.isLoading}
            onClick={() => void applyBulk("ACTIVE")}
          >
            Publish
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={bulkState.isLoading}
            onClick={() => void applyBulk("DRAFT")}
          >
            Move to draft
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={bulkState.isLoading}
            onClick={() => void applyBulk("ARCHIVED")}
          >
            Archive
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked([])}>
            Clear
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load products")}
        </p>
      ) : null}
      {isLoading ? <Loading /> : null}

      {data ? (
        <div className="overflow-x-auto rounded-lg border border-biscuit">
          <table className="w-full text-left text-sm">
            <thead className="bg-biscuit/30 text-cocoa/80">
              <tr>
                {manage ? (
                  <th className="w-10 px-3 py-2">
                    <input
                      type="checkbox"
                      className="size-4"
                      aria-label="Select every product on this page"
                      checked={allPicked}
                      onChange={() => setPicked(toggleAll(picked, pageIds))}
                    />
                  </th>
                ) : null}
                <SortHeader
                  className="px-3"
                  label="Product"
                  dir={sort === "name" ? "ascending" : undefined}
                  onSort={() =>
                    setUrl({
                      sort: sort === "name" ? "newest" : "name",
                      page: "1",
                    })
                  }
                />
                {siteConfig.catalogue.categories ? (
                  <th className="px-3 py-2">Category</th>
                ) : null}
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">From</th>
                <th className="px-3 py-2 text-right">Stock</th>
                <th className="px-3 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-biscuit/60">
              {rows.map((p) => (
                <tr
                  key={p.id}
                  className={isFetching ? "opacity-60" : undefined}
                >
                  {manage ? (
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        className="size-4"
                        aria-label={`Select ${p.name}`}
                        checked={picked.includes(p.id)}
                        onChange={() => setPicked(toggleId(picked, p.id))}
                      />
                    </td>
                  ) : null}
                  <td className="px-3 py-2">
                    <Link
                      className="font-medium hover:underline"
                      href={`/admin/products/${p.id}`}
                    >
                      {p.name}
                    </Link>
                    <div className="text-xs text-cocoa/60">
                      {p.variantCount} variant{p.variantCount === 1 ? "" : "s"}
                      {p.isFeatured ? " · featured" : ""}
                      {orderBadges(p.badges).map(
                        (b) => ` · ${BADGE_LABEL[b].toLowerCase()}`,
                      )}
                    </div>
                  </td>
                  {siteConfig.catalogue.categories ? (
                    <td className="px-3 py-2">{p.category}</td>
                  ) : null}
                  <td className="px-3 py-2">
                    <Badge tone={tone[p.status]}>
                      {p.status.toLowerCase()}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {formatMoney(p.priceFrom)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {p.stock === null ? "made to order" : p.stock}
                    {p.lowStock ? (
                      <span className="ml-1">
                        <Badge tone="warn">low</Badge>
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {manage && p.status !== "ARCHIVED" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void archiveOne(p.id, p.name, p.status)}
                      >
                        Archive
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-10 text-center text-cocoa/70"
                  >
                    {url.q || url.status ? (
                      <>
                        No products match.{" "}
                        <button
                          type="button"
                          className="text-burgundy underline"
                          onClick={() => {
                            setQ("");
                            setUrl({ q: "", status: "", page: "1" });
                          }}
                        >
                          Show all products
                        </button>
                      </>
                    ) : manage ? (
                      <>
                        No products yet.{" "}
                        <Link
                          href="/admin/products/new"
                          className="text-burgundy underline"
                        >
                          Add the first product
                        </Link>
                      </>
                    ) : (
                      "No products yet."
                    )}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {data && data.meta.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setUrl({ page: String(page - 1) })}
          >
            Previous
          </Button>
          <span>
            Page {data.meta.pageNumber} of {data.meta.totalPages} ·{" "}
            {data.meta.totalCount} products
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= data.meta.totalPages}
            onClick={() => setUrl({ page: String(page + 1) })}
          >
            Next
          </Button>
        </div>
      ) : null}
    </section>
  );
}
