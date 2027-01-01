"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loading } from "@/components/ui/loading";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { PRESETS, presetRange, type Preset } from "@/lib/admin/reports";
import {
  describe,
  duration,
  LEVELS,
  sourceOf,
  visits,
} from "@/lib/admin/visitors";
import { apiMessage } from "@/lib/store/base-api";
import {
  useVisitorQuery,
  useVisitorsQuery,
  type InterestLevel,
  type VisitorRow,
} from "@/lib/store/report-api";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  });

function Who({ v }: { v: VisitorRow }) {
  if (!v.who)
    return (
      <span className="text-cocoa/70">
        Unknown visitor
        <span className="sr-only"> (not signed in, never ordered)</span>
      </span>
    );
  const contact = v.who.phone ?? v.who.email;
  return (
    <span className="flex flex-col">
      <span className="font-medium">{v.who.name ?? "—"}</span>
      <span className="text-xs text-cocoa/70">
        {contact}
        {v.who.kind === "guest" ? " · guest" : ""}
      </span>
    </span>
  );
}

/**
 * The people behind the visits (D-114), most interested first: signed-in
 * customers by name, guests by the order they placed, everyone else as an
 * unknown visitor. Open a row for what they did, visit by visit.
 */
export function VisitorsReport() {
  const params = useSearchParams();
  const productParam = params.get("product") ?? "";
  const productName = params.get("name") ?? "";
  const [preset, setPreset] = useState<Preset>("last30");
  const [level, setLevel] = useState<"" | InterestLevel>("");
  const [identified, setIdentified] = useState(false);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [productId, setProductId] = useState(productParam);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const range = presetRange(preset);

  // "See who" on the product interest tab lands here with a product; a new
  // one in the address replaces whatever was picked (set during render, as
  // React advises for state that follows a prop).
  const [seenParam, setSeenParam] = useState(productParam);
  if (seenParam !== productParam) {
    setSeenParam(productParam);
    setProductId(productParam);
    setPage(1);
  }
  // Search as the name or number is typed, once it stops for a moment.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isFetching, isError, error } = useVisitorsQuery({
    ...range,
    level,
    identified,
    productId,
    q,
    page,
  });

  return (
    <section aria-labelledby="visitors-title" className="space-y-4">
      <div className="space-y-1">
        <h2 id="visitors-title" className="font-display text-2xl font-semibold">
          Visitors
        </h2>
        <p className="max-w-3xl text-sm text-cocoa/70">
          Who is visiting and how interested they look. Customers show by name
          once they sign in or order; their earlier visits from the same browser
          count too.
        </p>
      </div>

      <div
        role="group"
        aria-label="Visitor filters"
        className="flex flex-wrap items-end gap-3"
      >
        <Select
          aria-label="Period"
          className="w-40"
          value={preset}
          onChange={(e) => {
            setPreset(e.target.value as Preset);
            setPage(1);
          }}
        >
          {Object.entries(PRESETS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Interest"
          className="w-40"
          value={level}
          onChange={(e) => {
            setLevel(e.target.value as "" | InterestLevel);
            setPage(1);
          }}
        >
          <option value="">Any interest</option>
          {Object.entries(LEVELS).map(([k, l]) => (
            <option key={k} value={k}>
              {l.label}
            </option>
          ))}
        </Select>
        <Input
          aria-label="Name, phone or email"
          placeholder="Name, phone or email"
          className="w-56"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="flex items-center gap-2 pb-2.5 text-sm">
          <input
            type="checkbox"
            checked={identified}
            onChange={(e) => {
              setIdentified(e.target.checked);
              setPage(1);
            }}
          />
          Only people we can name
        </label>
        {productId ? (
          <span className="flex items-center gap-2 pb-2 text-sm">
            <Badge>Looked at {productName || "one product"}</Badge>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setProductId("");
                setPage(1);
              }}
            >
              Clear
            </Button>
          </span>
        ) : null}
        {isFetching ? (
          <span className="pb-2.5 text-cocoa/70">
            <Spinner label="Updating the list" />
          </span>
        ) : null}
      </div>

      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load visitors")}
        </p>
      ) : !data ? (
        <Loading />
      ) : (
        <div aria-busy={isFetching} className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(
              [
                ["Visitors", data.summary.visitors],
                ["We can name", data.summary.identified],
                ["Came back", data.summary.returning],
                ["Hot", data.summary.hot],
                ["Warm", data.summary.warm],
                ["Ordered", data.summary.ordered],
              ] as const
            ).map(([label, value]) => (
              <div
                key={label}
                className="rounded-lg border border-biscuit bg-ivory p-3"
              >
                <dt className="text-xs font-medium text-cocoa/70">{label}</dt>
                <dd className="text-lg">{value}</dd>
              </div>
            ))}
          </dl>
          {data.countedFrom ? (
            <p className="text-sm text-cocoa/70">
              Counted from {data.countedFrom}: visits older than 13 months are
              kept only as daily totals.
            </p>
          ) : null}

          {!data.rows.length ? (
            <p className="rounded-lg border border-biscuit bg-ivory p-5 text-sm text-cocoa/80">
              Nobody matches in this period.
            </p>
          ) : (
            <ul className="divide-y divide-biscuit/60 rounded-lg border border-biscuit bg-ivory">
              {data.rows.map((v) => (
                <li key={v.personId}>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3 text-sm">
                    <span className="min-w-44 flex-1">
                      <Who v={v} />
                    </span>
                    <Badge tone={LEVELS[v.level].tone}>
                      {LEVELS[v.level].label}
                    </Badge>
                    <span title="Visits in the period">
                      {v.sessions} {v.sessions === 1 ? "visit" : "visits"}
                      {v.returning ? " · came back" : ""}
                    </span>
                    <span title="Different products looked at">
                      {v.productsViewed} products
                    </span>
                    <span title="Times something was added to the basket">
                      {v.basketAdds} to basket
                    </span>
                    <span title="Time with the shop on screen">
                      {duration(v.engagedSeconds)}
                    </span>
                    <span className="text-cocoa/70">
                      Last seen {when(v.lastSeenAt)}
                    </span>
                    {v.source ? (
                      <span className="text-cocoa/70">from {v.source}</span>
                    ) : null}
                    <Button
                      size="sm"
                      variant="outline"
                      aria-expanded={open === v.personId}
                      onClick={() =>
                        setOpen(open === v.personId ? null : v.personId)
                      }
                    >
                      {open === v.personId ? "Close" : "What they did"}
                    </Button>
                  </div>
                  {open === v.personId ? (
                    <VisitorHistory
                      visitor={v}
                      from={range.from}
                      to={range.to}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {data.meta.totalPages > 1 ? (
            <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span>
                Page {page} of {data.meta.totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </nav>
          ) : null}

          <div className="space-y-1 text-xs text-cocoa/70">
            <p>{data.definitions.level}</p>
            <p>{data.definitions.who}</p>
            <p>{data.definitions.optOut}</p>
          </div>
        </div>
      )}
    </section>
  );
}

function VisitorHistory({
  visitor,
  from,
  to,
}: {
  visitor: VisitorRow;
  from: string;
  to: string;
}) {
  const { data, isError, error } = useVisitorQuery({
    personId: visitor.personId,
    from,
    to,
  });
  const customerLink =
    visitor.who?.kind === "customer" && (visitor.who.phone ?? visitor.who.email)
      ? `/admin/customers?q=${encodeURIComponent(visitor.who.phone ?? visitor.who.email ?? "")}`
      : null;

  return (
    <div className="space-y-3 border-t border-biscuit/60 bg-cream/60 p-4 text-sm">
      {customerLink ? (
        <Link className="underline" href={customerLink}>
          Open in Customers
        </Link>
      ) : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load what they did")}
        </p>
      ) : !data ? (
        <Loading />
      ) : !data.timeline.length ? (
        <p className="text-cocoa/70">No visits in this period.</p>
      ) : (
        <ol className="space-y-4">
          {visits(data.timeline).map((visit, i) => {
            const start = visit.events[visit.events.length - 1];
            const came = visit.events.map(sourceOf).find(Boolean);
            return (
              <li key={`${visit.visit}-${i}`} className="space-y-1">
                <p className="font-medium">
                  Visit on {when(start.at)}
                  {came ? (
                    <span className="font-normal text-cocoa/70">
                      {" "}
                      · from {came}
                    </span>
                  ) : null}
                </p>
                <ul className="space-y-0.5 border-l-2 border-biscuit pl-3">
                  {visit.events.map((e, j) => (
                    <li key={j} className="flex gap-3">
                      <time
                        dateTime={e.at}
                        className="w-12 shrink-0 text-cocoa/60"
                      >
                        {new Date(e.at).toLocaleTimeString("en-GB", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Asia/Dhaka",
                        })}
                      </time>
                      <span>{describe(e)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
      {data?.truncated ? (
        <p className="text-xs text-cocoa/70">
          Showing the latest 300 things they did in this period.
        </p>
      ) : null}
    </div>
  );
}
