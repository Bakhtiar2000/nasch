"use client";

import { useState } from "react";
import { Select } from "@/components/ui/select";
import { apiMessage } from "@/lib/store/base-api";
import {
  useWebVitalsQuery,
  type VitalFigure,
  type VitalName,
} from "@/lib/store/report-api";
import { Loading } from "@/components/ui/loading";

const MEASURES: { key: VitalName; label: string; what: string }[] = [
  {
    key: "LCP",
    label: "Largest paint",
    what: "when the main picture or heading shows",
  },
  {
    key: "INP",
    label: "Response to taps",
    what: "how long a tap or click takes to show its effect",
  },
  {
    key: "CLS",
    label: "Layout shift",
    what: "how much the page jumps while loading (no unit)",
  },
  { key: "FCP", label: "First paint", what: "when anything first shows" },
  { key: "TTFB", label: "Server answer", what: "when the first byte arrives" },
];

const RATING: Record<VitalFigure["rating"], { text: string; tone: string }> = {
  GOOD: { text: "Good", tone: "text-sage" },
  NEEDS_IMPROVEMENT: { text: "Needs work", tone: "text-caramel" },
  POOR: { text: "Poor", tone: "text-burgundy" },
};

const ROUTE: Record<string, string> = {
  "/": "Home",
  "/shop": "Shop",
  "/search": "Search",
  "/collections": "Collections",
  "/collection/[slug]": "A collection",
  "/category/[slug]": "A category",
  "/product/[slug]": "A product",
  "/cart": "Basket",
  "/checkout": "Checkout",
  "/order/[number]": "Order confirmation",
  "/track": "Track an order",
  "/blog": "Journal",
  "/blog/[slug]": "A journal post",
  "/account": "Account",
  "/custom-orders": "Custom orders",
  "/[page]": "A content page",
  other: "Other",
};

const shown = (key: VitalName, v: number) =>
  key === "CLS"
    ? v.toFixed(2)
    : v >= 1000
      ? `${(v / 1000).toFixed(1)} s`
      : `${v} ms`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

function Figure({
  name,
  f,
  minSamples,
}: {
  name: VitalName;
  f: VitalFigure | undefined;
  minSamples: number;
}) {
  if (!f) return <span className="text-cocoa/60">—</span>;
  const few = f.samples < minSamples;
  return (
    <span>
      <span className="font-medium">{shown(name, f.p75)}</span>{" "}
      <span className={RATING[f.rating].tone}>{RATING[f.rating].text}</span>
      {few ? (
        <span className="block text-xs text-cocoa/60">
          only {f.samples} visits
        </span>
      ) : null}
    </span>
  );
}

/**
 * How fast the shop is for real visitors (D-86): the 75th percentile of each
 * measure, the figure Google judges a site by, overall and per kind of page.
 * Anonymous samples; figures from fewer than `minSamples` visits are marked.
 */
export function WebVitalsReport() {
  const [days, setDays] = useState<7 | 28 | 90>(28);
  const [device, setDevice] = useState<"" | "MOBILE" | "DESKTOP">("MOBILE");
  const { data, isFetching, isError, error } = useWebVitalsQuery({
    days,
    device,
  });

  return (
    <section aria-labelledby="vitals-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 id="vitals-title" className="font-display text-2xl font-semibold">
            Page speed for real visitors
          </h2>
          <p className="max-w-2xl text-sm text-cocoa/70">
            Three in four visits were at least this fast. Visitors who turned on
            “do not track” are not counted.
          </p>
        </div>
        <div
          className="flex gap-3"
          role="group"
          aria-label="Page speed filters"
        >
          <Select
            aria-label="Period"
            className="w-36"
            value={String(days)}
            onChange={(e) => setDays(Number(e.target.value) as 7 | 28 | 90)}
          >
            <option value="7">Last 7 days</option>
            <option value="28">Last 28 days</option>
            <option value="90">Last 90 days</option>
          </Select>
          <Select
            aria-label="Screen"
            className="w-36"
            value={device}
            onChange={(e) => setDevice(e.target.value as typeof device)}
          >
            <option value="MOBILE">Phones</option>
            <option value="DESKTOP">Computers</option>
            <option value="">All screens</option>
          </Select>
        </div>
      </div>

      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load page speed")}
        </p>
      ) : !data ? (
        <Loading />
      ) : !data.routes.length ? (
        <p className="rounded-lg border border-biscuit bg-ivory p-5 text-sm text-cocoa/80">
          No visits measured in this period yet. Figures appear as shoppers
          browse the live shop.
        </p>
      ) : (
        <div aria-busy={isFetching} className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {MEASURES.map((m) => (
              <div
                key={m.key}
                className="rounded-lg border border-biscuit bg-ivory p-4"
              >
                <dt className="text-sm font-medium">
                  {m.label}{" "}
                  <span className="text-xs text-cocoa/60">({m.key})</span>
                </dt>
                <dd className="mt-1 text-lg">
                  <Figure
                    name={m.key}
                    f={data.overall[m.key]}
                    minSamples={data.minSamples}
                  />
                </dd>
                <dd className="mt-1 text-xs text-cocoa/70">
                  {m.what}. Good up to {shown(m.key, data.thresholds[m.key][0])}
                  {data.overall[m.key]
                    ? `; ${pct(data.overall[m.key]!.good)} of visits good`
                    : ""}
                </dd>
              </div>
            ))}
          </dl>

          <div className="overflow-x-auto rounded-lg border border-biscuit bg-ivory">
            <table className="w-full min-w-[40rem] text-sm">
              <caption className="sr-only">Page speed by kind of page</caption>
              <thead>
                <tr className="border-b border-biscuit text-left">
                  <th scope="col" className="p-3 font-medium">
                    Page
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Visits
                  </th>
                  {MEASURES.slice(0, 3).map((m) => (
                    <th key={m.key} scope="col" className="p-3 font-medium">
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.routes.map((r) => (
                  <tr
                    key={r.route}
                    className="border-b border-biscuit/60 last:border-0"
                  >
                    <th scope="row" className="p-3 text-left font-normal">
                      {ROUTE[r.route] ?? r.route}
                    </th>
                    <td className="p-3">{r.samples.toLocaleString("en-US")}</td>
                    {MEASURES.slice(0, 3).map((m) => (
                      <td key={m.key} className="p-3">
                        <Figure
                          name={m.key}
                          f={r.metrics[m.key]}
                          minSamples={data.minSamples}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
