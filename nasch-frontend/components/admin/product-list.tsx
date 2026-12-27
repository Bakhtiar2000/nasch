"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import {
  useAdminProductsQuery,
  useArchiveProductMutation,
} from "@/lib/store/admin-api";
import { useAppSelector } from "@/lib/store/hooks";
import { siteConfig } from "@/site.config";
import { BADGE_LABEL, orderBadges } from "@/lib/catalogue/badges";

const tone = { ACTIVE: "good", DRAFT: "neutral", ARCHIVED: "bad" } as const;

export function ProductList() {
  const user = useAppSelector((s) => s.auth.user);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("");
  const { data, isFetching, error } = useAdminProductsQuery({
    page,
    q: term || undefined,
    status: status || undefined,
  });
  const [archive] = useArchiveProductMutation();
  const manage = can(user, "products.manage");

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
          setPage(1);
          setTerm(q.trim());
        }}
      >
        <Input
          aria-label="Search products"
          placeholder="Search by name or SKU"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs"
        />
        <Select
          aria-label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="w-40"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      {error ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load products")}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-biscuit">
        <table className="w-full text-left text-sm">
          <thead className="bg-biscuit/30 text-cocoa/80">
            <tr>
              <th className="px-3 py-2">Product</th>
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
            {data?.data.map((p) => (
              <tr key={p.id} className={isFetching ? "opacity-60" : undefined}>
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
                  <Badge tone={tone[p.status]}>{p.status.toLowerCase()}</Badge>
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
                      onClick={() => {
                        if (
                          confirm(
                            `Archive “${p.name}”? It disappears from the shop; orders keep it.`,
                          )
                        )
                          void archive(p.id);
                      }}
                    >
                      Archive
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
            {data && !data.data.length ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-3 py-10 text-center text-cocoa/70"
                >
                  No products match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {data && data.meta.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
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
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </section>
  );
}
