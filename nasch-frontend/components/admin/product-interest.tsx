"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Loading } from "@/components/ui/loading";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { PRESETS, presetRange, type Preset } from "@/lib/admin/reports";
import { duration, percent } from "@/lib/admin/visitors";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useProductInterestQuery,
  useReportCsvMutation,
  type InterestRow,
  type InterestSort,
} from "@/lib/store/report-api";

const SORTS: Record<InterestSort, string> = {
  viewers: "Most looked at",
  notBought: "Looked at, not bought",
  basket: "Most added to basket",
};

const COLUMNS: {
  key: string;
  label: string;
  cell: (r: InterestRow) => string;
  definition: string;
}[] = [
  {
    key: "viewers",
    label: "Looked",
    cell: (r) => String(r.viewers),
    definition: "viewers",
  },
  {
    key: "addedToBasket",
    label: "Basket",
    cell: (r) => `${r.addedToBasket} (${percent(r.basketRate)})`,
    definition: "addedToBasket",
  },
  {
    key: "viewerBuyers",
    label: "Bought",
    cell: (r) => `${r.viewerBuyers} (${percent(r.buyRate)})`,
    definition: "viewerBuyers",
  },
  {
    key: "notBought",
    label: "Not bought",
    cell: (r) => String(r.notBought),
    definition: "notBought",
  },
  {
    key: "readMost",
    label: "Read most",
    cell: (r) => percent(r.readMostRate),
    definition: "readMost",
  },
  {
    key: "averageTime",
    label: "Time / view",
    cell: (r) => (r.averageSeconds === null ? "—" : duration(r.averageSeconds)),
    definition: "averageTime",
  },
  {
    key: "orders",
    label: "Orders",
    cell: (r) => `${r.orders} (${r.units} pcs)`,
    definition: "orders",
  },
];

/**
 * Interest per product (D-114): which products people look at, put in the
 * basket and then buy, and which interest them without convincing them.
 * "See who" opens the visitor list filtered to that product.
 */
export function ProductInterest() {
  const user = useAppSelector((s) => s.auth.user);
  const [preset, setPreset] = useState<Preset>("last30");
  const [sort, setSort] = useState<InterestSort>("notBought");
  const range = presetRange(preset);
  const { data, isFetching, isError, error } = useProductInterestQuery({
    ...range,
    source: "",
    campaign: "",
    sort,
  });
  const [csv, csvState] = useReportCsvMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const seePeople = can(user, "customers.view");

  const download = () => {
    setProblem(null);
    void csv({ type: "interest", ...range, source: "", campaign: "" })
      .unwrap()
      .then((text) => {
        const url = URL.createObjectURL(
          new Blob([text], { type: "text/csv;charset=utf-8" }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = `nasch-interest-${range.from}-to-${range.to}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch((e) => setProblem(apiMessage(e, "Could not export")));
  };

  return (
    <section aria-labelledby="interest-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="interest-title"
            className="font-display text-2xl font-semibold"
          >
            Product interest
          </h2>
          <p className="max-w-2xl text-sm text-cocoa/70">
            What people look at, put in the basket and buy. A product many look
            at but few buy may need a better photo, description or price.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Select
            aria-label="Period"
            className="w-40"
            value={preset}
            onChange={(e) => setPreset(e.target.value as Preset)}
          >
            {Object.entries(PRESETS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Order by"
            className="w-52"
            value={sort}
            onChange={(e) => setSort(e.target.value as InterestSort)}
          >
            {Object.entries(SORTS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={download}
            disabled={csvState.isLoading || !data?.rows.length}
          >
            Export CSV
          </Button>
          {isFetching ? <Spinner label="Updating the report" /> : null}
        </div>
      </div>

      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load product interest")}
        </p>
      ) : !data ? (
        <Loading />
      ) : !data.rows.length ? (
        <p className="rounded-lg border border-biscuit bg-ivory p-5 text-sm text-cocoa/80">
          Nobody looked at a product page in this period.
        </p>
      ) : (
        <div aria-busy={isFetching} className="space-y-3">
          {data.countedFrom ? (
            <p className="text-sm text-cocoa/70">
              Counted from {data.countedFrom}: visits older than 13 months are
              kept only as daily totals.
            </p>
          ) : null}
          <div className="overflow-x-auto rounded-lg border border-biscuit bg-ivory">
            <table className="w-full min-w-[52rem] text-sm">
              <thead>
                <tr className="border-b border-biscuit text-left">
                  <th scope="col" className="p-3 font-medium">
                    Product
                  </th>
                  {COLUMNS.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      className="p-3 font-medium"
                      title={data.definitions[c.definition]}
                    >
                      {c.label}
                    </th>
                  ))}
                  {seePeople ? (
                    <th scope="col" className="p-3">
                      <span className="sr-only">People</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr
                    key={r.productId}
                    className="border-b border-biscuit/60 last:border-0"
                  >
                    <th scope="row" className="p-3 text-left font-normal">
                      <Link
                        className="underline-offset-2 hover:underline"
                        href={`/product/${r.slug}`}
                        target="_blank"
                      >
                        {r.name}
                      </Link>
                    </th>
                    {COLUMNS.map((c) => (
                      <td key={c.key} className="p-3 whitespace-nowrap">
                        {c.cell(r)}
                      </td>
                    ))}
                    {seePeople ? (
                      <td className="p-3">
                        <Link
                          className="text-sm underline"
                          href={`/admin/reports?tab=visitors&product=${r.productId}&name=${encodeURIComponent(r.name)}`}
                        >
                          See who
                        </Link>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="grid gap-2 text-xs text-cocoa/70 sm:grid-cols-2">
            {COLUMNS.map((c) => (
              <div key={c.key}>
                <dt className="inline font-medium">{c.label}: </dt>
                <dd className="inline">{data.definitions[c.definition]}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
