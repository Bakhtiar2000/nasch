"use client";

import { useState } from "react";
import { Select } from "@/components/ui/select";
import { Loading } from "@/components/ui/loading";
import { PRESETS, presetRange, type Preset } from "@/lib/admin/reports";
import { apiMessage } from "@/lib/store/base-api";
import {
  useCocoReportQuery,
  type CocoLineFigures,
} from "@/lib/store/report-api";

/** What each kind of greeting is, in the console's words (lib/coco/pick.ts). */
const STAGES: Record<string, string> = {
  placed: "Order received",
  preparing: "Order being prepared",
  onTheWay: "Order on its way",
  delivered: "Order delivered",
  occasion: "Saved occasion coming up",
  festival: "Festival greeting",
  regular: "Regular customer welcomed back",
  customer: "Customer welcomed back",
  firstTreat: "Signed in, no order yet",
  basket: "Basket left from last time",
  longAway: "Back after a month or more",
  signIn: "Suggested signing in",
  buddy: "Frequent visitor welcomed",
  intro: "Second visit: Coco says hello",
};

const pct = (r: number | null) =>
  r === null ? "—" : `${Math.round(r * 1000) / 10}%`;

/** Hushed on more than one in twenty: worth rewording or switching off. */
const TOO_MUCH = 0.05;

/**
 * Coco's greetings (D-117): what he said on the home page, how often its
 * button was used, and how often he was hushed. A high hush rate means a
 * kind of greeting is annoying people.
 */
export function CocoReport() {
  const [preset, setPreset] = useState<Preset>("last30");
  const { data, isFetching, isError, error } = useCocoReportQuery(
    presetRange(preset),
  );

  const row = (s: CocoLineFigures, label: string, total = false) => (
    <tr
      key={s.stage}
      className={
        total
          ? "border-t-2 border-biscuit font-medium"
          : "border-b border-biscuit/60 last:border-0"
      }
    >
      <th scope="row" className="p-3 text-left font-normal">
        {label}
      </th>
      <td className="p-3">{s.shown}</td>
      <td className="p-3">{s.clicked}</td>
      <td className="p-3">{pct(s.clickRate)}</td>
      <td className="p-3">{s.hushed}</td>
      <td
        className={
          s.hushRate !== null && s.hushRate > TOO_MUCH
            ? "p-3 font-medium text-burgundy"
            : "p-3"
        }
      >
        {pct(s.hushRate)}
      </td>
    </tr>
  );

  return (
    <section aria-labelledby="coco-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 id="coco-title" className="font-display text-2xl font-semibold">
            Coco’s greetings
          </h2>
          <p className="max-w-2xl text-sm text-cocoa/70">
            What Coco said to visitors on the home page, and how they took it.
            Switch a kind off, or set a festival greeting, under Settings →
            Coco.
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
          {apiMessage(error, "Could not load Coco’s greetings")}
        </p>
      ) : !data ? (
        <Loading />
      ) : !data.total.shown && !data.total.hushed ? (
        <p className="rounded-lg border border-biscuit bg-ivory p-5 text-sm text-cocoa/80">
          Coco said nothing in this period.
        </p>
      ) : (
        <div aria-busy={isFetching} className="space-y-3">
          <div className="overflow-x-auto rounded-lg border border-biscuit bg-ivory">
            <table className="w-full min-w-[38rem] text-sm">
              <caption className="sr-only">Greetings by kind</caption>
              <thead>
                <tr className="border-b border-biscuit text-left">
                  <th scope="col" className="p-3 font-medium">
                    Greeting
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Shown
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Button used
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Use rate
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Hushed
                  </th>
                  <th scope="col" className="p-3 font-medium">
                    Hush rate
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.stages.map((s) => row(s, STAGES[s.stage] ?? s.stage))}
                {row(data.total, "All greetings", true)}
              </tbody>
            </table>
          </div>
          <ul className="space-y-1 text-xs text-cocoa/70">
            <li>{data.definitions.shown}</li>
            <li>{data.definitions.clicked}</li>
            <li>{data.definitions.hushed} Hush rates above 5% are marked.</li>
            <li>
              Visitors with Do Not Track or Global Privacy Control on are not
              counted.
            </li>
          </ul>
        </div>
      )}
    </section>
  );
}
