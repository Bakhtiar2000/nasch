"use client";

import { useState } from "react";
import { Select } from "@/components/ui/select";
import { PRESETS, presetRange, type Preset } from "@/lib/admin/reports";
import { formatMoney } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import {
  useDeliveryReportQuery,
  type OutcomeFigures,
  type OutcomeGroup,
} from "@/lib/store/report-api";
import { Loading } from "@/components/ui/loading";

const rate = (r: number | null) => (r === null ? "—" : `${r}%`);

/** A failure rate worth a second look: a third more than the shop's own. */
const high = (r: number | null, shop: number | null) =>
  r !== null && shop !== null && r > 0 && r >= shop * 1.33;

function Table({
  title,
  rows,
  shop,
}: {
  title: string;
  rows: OutcomeGroup[];
  shop: number | null;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-biscuit bg-ivory">
      <table className="w-full min-w-[34rem] text-sm">
        <caption className="p-3 text-left font-medium">{title}</caption>
        <thead>
          <tr className="border-y border-biscuit text-left">
            <th scope="col" className="p-3 font-medium">
              <span className="sr-only">Group</span>
            </th>
            <th scope="col" className="p-3 font-medium">
              Sent
            </th>
            <th scope="col" className="p-3 font-medium">
              Delivered
            </th>
            <th scope="col" className="p-3 font-medium">
              Came back
            </th>
            <th scope="col" className="p-3 font-medium">
              Still out
            </th>
            <th scope="col" className="p-3 font-medium">
              Failure rate
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((g) => (
            <tr
              key={g.key}
              className="border-b border-biscuit/60 last:border-0"
            >
              <th scope="row" className="p-3 text-left font-normal">
                {g.label}
              </th>
              <td className="p-3">{g.dispatched}</td>
              <td className="p-3">{g.delivered}</td>
              <td className="p-3">{g.failed}</td>
              <td className="p-3">{g.open}</td>
              <td
                className={
                  high(g.failureRate, shop)
                    ? "p-3 font-medium text-burgundy"
                    : "p-3"
                }
              >
                {rate(g.failureRate)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CARDS: { key: keyof OutcomeFigures; label: string }[] = [
  { key: "dispatched", label: "Sent out" },
  { key: "delivered", label: "Delivered" },
  { key: "failed", label: "Came back undelivered" },
  { key: "open", label: "Still out" },
  { key: "failureRate", label: "Failure rate" },
  { key: "failedValue", label: "Value that came back" },
];

/**
 * Delivery outcomes (M-62, D-95): of the parcels that left in the period, how
 * many reached the customer and how many came back — by district, risk score,
 * first or repeat customer and payment method. The risk table is how the
 * risk weights (D-91) get tuned on real orders.
 */
export function DeliveryReport() {
  const [preset, setPreset] = useState<Preset>("last30");
  const range = presetRange(preset);
  const { data, isFetching, isError, error } = useDeliveryReportQuery(range);

  const shown = (k: keyof OutcomeFigures, t: OutcomeFigures) =>
    k === "failureRate"
      ? rate(t.failureRate)
      : k === "failedValue"
        ? formatMoney(t.failedValue)
        : String(t[k]);

  return (
    <section aria-labelledby="delivery-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="delivery-title"
            className="font-display text-2xl font-semibold"
          >
            Delivery outcomes
          </h2>
          <p className="max-w-2xl text-sm text-cocoa/70">
            Parcels that left the shop in the period and how they ended. Refused
            and unreachable deliveries cost the delivery both ways.
          </p>
        </div>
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
      </div>

      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load delivery outcomes")}
        </p>
      ) : !data ? (
        <Loading />
      ) : !data.totals.dispatched ? (
        <p className="rounded-lg border border-biscuit bg-ivory p-5 text-sm text-cocoa/80">
          Nothing was sent out in this period.
        </p>
      ) : (
        <div aria-busy={isFetching} className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CARDS.map((c) => (
              <div
                key={c.key}
                className="rounded-lg border border-biscuit bg-ivory p-4"
              >
                <dt className="text-sm font-medium">{c.label}</dt>
                <dd className="mt-1 text-lg">{shown(c.key, data.totals)}</dd>
                <dd className="mt-1 text-xs text-cocoa/70">
                  {data.definitions[c.key]}
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-4 lg:grid-cols-2">
            <Table
              title="By risk score when ordered"
              rows={data.byRisk}
              shop={data.totals.failureRate}
            />
            <Table
              title="First order or repeat customer"
              rows={data.byCustomer}
              shop={data.totals.failureRate}
            />
            <Table
              title="By district"
              rows={data.byDistrict}
              shop={data.totals.failureRate}
            />
            <Table
              title="By payment"
              rows={data.byPayment}
              shop={data.totals.failureRate}
            />
          </div>
          <p className="text-xs text-cocoa/70">
            {data.definitions.risk} {data.definitions.customer} Rates well above
            the shop’s own are marked.
          </p>
        </div>
      )}
    </section>
  );
}
