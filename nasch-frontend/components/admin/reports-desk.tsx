"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  PRESETS,
  axisLabel,
  niceTicks,
  presetRange,
  shortDay,
  type Preset,
  type ReportFilter,
} from "@/lib/admin/reports";
import { formatMoney } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import {
  useReportCsvMutation,
  useReportOverviewQuery,
  type FunnelStep,
  type Overview,
} from "@/lib/store/report-api";
import { Spinner } from "@/components/ui/spinner";

const taka = (v: string | null) => (v === null ? "—" : formatMoney(v));
const count = (v: number | null) =>
  v === null ? "—" : v.toLocaleString("en-US");

const STEP: Record<FunnelStep["key"], string> = {
  visitors: "Visitors",
  productViews: "Viewed a product",
  addToCart: "Added to basket",
  checkoutStarted: "Started checkout",
  orderPlaced: "Orders placed",
  paymentCompleted: "Paid",
  orderDelivered: "Delivered",
};

/**
 * Sales, money received, the funnel and where customers came from, for a
 * range of Dhaka days. Every number comes from the API with its definition;
 * placed, paid and delivered are never mixed, and revenue is money received.
 */
export function ReportsDesk() {
  const [preset, setPreset] = useState<Preset | "custom">("last30");
  const [range, setRange] = useState(() => presetRange("last30"));
  const [source, setSource] = useState("");
  const [campaign, setCampaign] = useState("");
  const filter: ReportFilter = { ...range, source, campaign };
  const { data, isFetching, isError, error } = useReportOverviewQuery(filter);
  const [csv, csvState] = useReportCsvMutation();
  const [problem, setProblem] = useState<string | null>(null);

  const download = (type: "sales" | "products" | "sources") => {
    setProblem(null);
    void csv({ type, ...filter })
      .unwrap()
      .then((text) => {
        const url = URL.createObjectURL(
          new Blob([text], { type: "text/csv;charset=utf-8" }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = `nasch-${type}-${range.from}-to-${range.to}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch((e) => setProblem(apiMessage(e, "Could not export")));
  };

  return (
    <div className="space-y-8">
      <p className="text-sm text-cocoa/70">
        Days are Bangladesh days. Revenue is money received, not orders placed.
        Google Analytics and Meta will show fewer visitors than this page: they
        count only people who accepted cookies and do not block them. Use these
        figures for money and orders, and theirs for ads.
      </p>

      <div
        role="group"
        aria-label="Report filters"
        className="flex flex-wrap items-end gap-3"
      >
        <Select
          aria-label="Period"
          className="w-40"
          value={preset}
          onChange={(e) => {
            const p = e.target.value as Preset | "custom";
            setPreset(p);
            if (p !== "custom") setRange(presetRange(p));
          }}
        >
          {Object.entries(PRESETS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
          <option value="custom">Custom</option>
        </Select>
        <Input
          aria-label="From"
          type="date"
          className="w-40"
          value={range.from}
          max={range.to}
          onChange={(e) => {
            if (!e.target.value) return;
            setPreset("custom");
            setRange({ ...range, from: e.target.value });
          }}
        />
        <Input
          aria-label="To"
          type="date"
          className="w-40"
          value={range.to}
          min={range.from}
          onChange={(e) => {
            if (!e.target.value) return;
            setPreset("custom");
            setRange({ ...range, to: e.target.value });
          }}
        />
        <Select
          aria-label="Source"
          className="w-44"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value="">All sources</option>
          {data?.choices.sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
          <option value="(unknown)">(unknown)</option>
        </Select>
        <Select
          aria-label="Campaign"
          className="w-44"
          value={campaign}
          onChange={(e) => setCampaign(e.target.value)}
        >
          <option value="">All campaigns</option>
          {data?.choices.campaigns.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        {isFetching ? (
          <span className="pb-2.5 text-cocoa/70">
            <Spinner label="Updating the report" />
          </span>
        ) : null}
      </div>

      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load the report")}
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      {data ? (
        <Report
          data={data}
          download={download}
          exporting={csvState.isLoading}
        />
      ) : null}
    </div>
  );
}

function Report({
  data,
  download,
  exporting,
}: {
  data: Overview;
  download: (t: "sales" | "products" | "sources") => void;
  exporting: boolean;
}) {
  const t = data.totals;
  const d = data.definitions;
  const empty = t.ordersPlaced === 0 && t.paymentsReceived === "0.00";

  return (
    <>
      <section aria-labelledby="totals" className="space-y-4">
        <h2 id="totals" className="sr-only">
          Totals
        </h2>
        <div>
          <p className="text-sm text-cocoa/70">Money received</p>
          <p className="text-5xl font-semibold text-cocoa">
            {taka(t.moneyReceived)}
          </p>
          <p className="mt-1 max-w-2xl text-sm text-cocoa/70">
            {d.moneyReceived}
          </p>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Tile
            label="Orders placed"
            value={count(t.ordersPlaced)}
            note={`${count(t.ordersCancelled)} cancelled or refused`}
            definition={d.ordersPlaced}
          />
          <Tile
            label="Order value"
            value={taka(t.orderValue)}
            definition={d.orderValue}
          />
          <Tile
            label="Average order"
            value={taka(t.averageOrderValue)}
            definition={d.averageOrderValue}
          />
          <Tile
            label="Paid orders"
            value={count(t.paidOrders)}
            definition={d.paidOrders}
          />
          <Tile
            label="Delivered"
            value={count(t.delivered)}
            definition={d.delivered}
          />
          <Tile
            label="Refunds"
            value={taka(t.refunds)}
            definition={d.refunds}
          />
          <Tile
            label="New customers"
            value={count(t.newCustomers)}
            definition={d.newCustomers}
          />
          <Tile
            label="Conversion"
            value={
              data.conversionRate === null || data.conversionRate > 100
                ? "—"
                : `${data.conversionRate}%`
            }
            note={
              data.visitorsCountedFrom
                ? "Not shown: visits older than 13 months are kept only as daily totals."
                : data.conversionRate !== null && data.conversionRate > 100
                  ? "More orders than visitors: visitor counting does not cover the whole period."
                  : undefined
            }
            definition="Orders placed per hundred visitors in the period."
          />
        </dl>
      </section>

      <section aria-labelledby="daily" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="daily" className="font-display text-2xl font-semibold">
            By day
          </h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={exporting}
            onClick={() => download("sales")}
          >
            Download by day (CSV)
          </Button>
        </div>
        {empty ? (
          <p className="text-cocoa/70">No orders or payments in this period.</p>
        ) : (
          <div className="grid gap-8 lg:grid-cols-2">
            <ColumnChart
              title="Money received per day"
              rows={data.series.map((r) => ({
                key: r.day,
                label: r.day,
                value: Number(r.moneyReceived),
                display: taka(r.moneyReceived),
              }))}
            />
            <ColumnChart
              title="Orders placed per day"
              integer
              rows={data.series.map((r) => ({
                key: r.day,
                label: r.day,
                value: r.ordersPlaced,
                display: `${r.ordersPlaced} orders`,
              }))}
            />
          </div>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer text-cocoa/80">
            Show by day as a table
          </summary>
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="w-full text-left tabular-nums">
              <thead className="border-b border-biscuit text-cocoa/70">
                <tr>
                  <th className="py-1">Day</th>
                  <th className="text-end">Placed</th>
                  <th className="text-end">Cancelled</th>
                  <th className="text-end">Order value</th>
                  <th className="text-end">Received</th>
                  <th className="text-end">Refunds</th>
                  <th className="text-end">Money received</th>
                  <th className="text-end">Delivered</th>
                </tr>
              </thead>
              <tbody>
                {data.series.map((r) => (
                  <tr key={r.day} className="border-b border-biscuit/40">
                    <td className="py-1">{r.day}</td>
                    <td className="text-end">{r.ordersPlaced}</td>
                    <td className="text-end">{r.ordersCancelled}</td>
                    <td className="text-end">{taka(r.orderValue)}</td>
                    <td className="text-end">{taka(r.paymentsReceived)}</td>
                    <td className="text-end">{taka(r.refunds)}</td>
                    <td className="text-end">{taka(r.moneyReceived)}</td>
                    <td className="text-end">{r.delivered}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section aria-labelledby="funnel" className="space-y-3">
        <h2 id="funnel" className="font-display text-2xl font-semibold">
          Funnel
        </h2>
        <p className="max-w-3xl text-sm text-cocoa/70">
          {d.funnelVisitors} {d.funnelOrders}
        </p>
        {data.visitorsCountedFrom ? (
          <p className="max-w-3xl text-sm text-cocoa/70">
            {data.range.to < data.visitorsCountedFrom
              ? "Visitor steps are not counted for this period: visits older than 13 months are kept only as daily totals, which cannot tell how many different people came."
              : `Visitor steps count visits from ${shortDay(data.visitorsCountedFrom)} ${data.visitorsCountedFrom.slice(0, 4)} only: older visits are kept only as daily totals, which cannot tell how many different people came over a whole period.`}
          </p>
        ) : null}
        <Funnel steps={data.funnel} />
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="products" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="products" className="font-display text-2xl font-semibold">
              Top products
            </h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={exporting}
              onClick={() => download("products")}
            >
              CSV
            </Button>
          </div>
          <p className="text-sm text-cocoa/70">
            In orders placed in the period, not cancelled or refused. Value is
            what was ordered, not money received.
          </p>
          {data.topProducts.length === 0 ? (
            <p className="text-cocoa/70">Nothing ordered in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm tabular-nums">
                <thead className="border-b border-biscuit text-cocoa/70">
                  <tr>
                    <th className="py-1">Product</th>
                    <th className="text-end">Units</th>
                    <th className="text-end">Orders</th>
                    <th className="text-end">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topProducts.map((p) => (
                    <tr
                      key={p.productId}
                      className="border-b border-biscuit/40"
                    >
                      <td className="py-1">{p.name}</td>
                      <td className="text-end">{p.units}</td>
                      <td className="text-end">{p.orders}</td>
                      <td className="text-end">{taka(p.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="sources" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="sources" className="font-display text-2xl font-semibold">
              Where customers came from
            </h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={exporting}
              onClick={() => download("sources")}
            >
              CSV
            </Button>
          </div>
          <p className="text-sm text-cocoa/70">{d.source}</p>
          {data.sources.length === 0 ? (
            <p className="text-cocoa/70">No orders in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm tabular-nums">
                <thead className="border-b border-biscuit text-cocoa/70">
                  <tr>
                    <th className="py-1">Source / medium</th>
                    <th className="text-end">Orders</th>
                    <th className="text-end">Order value</th>
                    <th className="text-end">Money received</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sources.map((s) => (
                    <tr
                      key={`${s.source}/${s.medium ?? ""}`}
                      className="border-b border-biscuit/40"
                    >
                      <td className="py-1">
                        {s.source}
                        {s.medium ? (
                          <span className="text-cocoa/70"> / {s.medium}</span>
                        ) : null}
                      </td>
                      <td className="text-end">{s.orders}</td>
                      <td className="text-end">{taka(s.orderValue)}</td>
                      <td className="text-end">{taka(s.moneyReceived)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function Tile({
  label,
  value,
  note,
  definition,
}: {
  label: string;
  value: string;
  note?: string;
  definition: string;
}) {
  return (
    <div className="rounded-lg border border-biscuit bg-ivory p-4">
      <dt className="text-sm text-cocoa/70">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-cocoa">{value}</dd>
      {note ? <dd className="text-sm text-cocoa/80">{note}</dd> : null}
      <dd className="mt-2 text-xs text-cocoa/70">{definition}</dd>
    </div>
  );
}

/**
 * One series of columns from a shared baseline (negatives hang below it).
 * Hovering a day shows its value; the table view below carries every value
 * for keyboard and screen-reader users.
 */
function ColumnChart({
  title,
  rows,
  integer = false,
}: {
  title: string;
  rows: { key: string; label: string; value: number; display: string }[];
  integer?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const values = rows.map((r) => r.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values), 4, integer);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const zero = pct(0);
  const labelEvery = Math.max(1, Math.ceil(rows.length / 6));
  const total = values.reduce((a, b) => a + b, 0);

  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-medium text-cocoa">
        {title}
      </figcaption>
      <div
        role="img"
        aria-label={`${title}: ${rows.length} days from ${rows[0]?.label} to ${rows[rows.length - 1]?.label}; the table below has every value.`}
        className="flex gap-2"
      >
        <div className="relative h-48 w-12 shrink-0 text-end text-xs text-cocoa/70 tabular-nums">
          {ticks.map((v) => (
            <span
              key={v}
              className="absolute right-0 translate-y-1/2"
              style={{ bottom: `${pct(v)}%` }}
            >
              {axisLabel(v, Math.max(Math.abs(lo), Math.abs(hi)))}
            </span>
          ))}
        </div>
        <div className="relative h-48 flex-1">
          {ticks.map((v) => (
            <div
              key={v}
              aria-hidden
              className={`absolute inset-x-0 h-px ${v === 0 ? "bg-cocoa/40" : "bg-biscuit/60"}`}
              style={{ bottom: `${pct(v)}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {rows.map((r, i) => {
              const up = r.value >= 0;
              const h = Math.abs(pct(r.value) - zero);
              return (
                <div
                  key={r.key}
                  className="relative h-full min-w-0 flex-1"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                >
                  {r.value !== 0 ? (
                    <div
                      className={`absolute left-1/2 -translate-x-1/2 bg-chart ${up ? "rounded-t" : "rounded-b"} ${hover === i ? "opacity-80" : ""}`}
                      style={{
                        width: "min(24px, calc(100% - 2px))",
                        height: `${h}%`,
                        ...(up
                          ? { bottom: `${zero}%` }
                          : { top: `${100 - zero}%` }),
                      }}
                    />
                  ) : null}
                  {hover === i ? (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded border border-biscuit bg-ivory px-2 py-1 text-xs text-cocoa shadow"
                    >
                      <span className="block text-cocoa/70">
                        {shortDay(r.label)}
                      </span>
                      <span className="font-medium">{r.display}</span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex gap-2 text-xs text-cocoa/70" aria-hidden>
        <div className="w-12 shrink-0" />
        <div className="flex flex-1">
          {rows.map((r, i) => (
            <span
              key={r.key}
              className="min-w-0 flex-1 overflow-visible whitespace-nowrap"
            >
              {i % labelEvery === 0 ? shortDay(r.label) : ""}
            </span>
          ))}
        </div>
      </div>
      {total === 0 ? (
        <p className="text-sm text-cocoa/70">Nothing in this period.</p>
      ) : null}
    </figure>
  );
}

function Funnel({ steps }: { steps: FunnelStep[] }) {
  const groups: [string, FunnelStep[]][] = [
    ["Browsers", steps.filter((s) => s.unit === "visitors")],
    ["Orders", steps.filter((s) => s.unit === "orders")],
  ];
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {groups.map(([name, group]) => {
        const top = Math.max(1, ...group.map((s) => s.count));
        return (
          <div key={name} className="space-y-2">
            <h3 className="text-sm font-medium text-cocoa/80">{name}</h3>
            <ol className="space-y-2">
              {group.map((s) => (
                <li key={s.key} className="text-sm">
                  <div className="flex justify-between gap-3">
                    <span>{STEP[s.key]}</span>
                    <span className="tabular-nums">
                      {s.count.toLocaleString("en-US")}
                      {s.ofPrevious !== null ? (
                        <span className="text-cocoa/70">
                          {" "}
                          · {s.ofPrevious}% of the step before
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-biscuit/40">
                    <div
                      className="h-2 rounded-full bg-chart"
                      style={{ width: `${(s.count / top) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}
