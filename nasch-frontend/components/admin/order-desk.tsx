"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import { shownByNotice } from "@/lib/store/notices";
import { bulkNotice, stillPicked } from "@/lib/admin/bulk";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useAddOrderNoteMutation,
  useAdminOrderQuery,
  useAdminOrdersQuery,
  useBulkStatusMutation,
  useChangeOrderStatusMutation,
  useExportOrdersMutation,
  useRecordCashMutation,
  useHoldOrderMutation,
  useReleaseHoldMutation,
} from "@/lib/store/ops-api";
import { OrderBlockPanel } from "@/components/admin/blocklist-desk";
import { StaffReturnForm } from "@/components/admin/returns-desk";
import { MoreFilters, QueueBar } from "@/components/admin/order-filters";
import {
  ORDER_URL_DEFAULTS,
  asOrderSort,
  cleanFilter,
  filterOfUrl,
  pageOf,
  urlOfFilter,
  type OrderFilter,
  type OrderSort,
} from "@/lib/admin/order-filters";
import { SortHeader } from "@/components/ui/sort-header";
import {
  ENDING,
  bulkStatusConfirm,
  statusConfirm,
} from "@/lib/admin/order-actions";
import { confirmAction } from "@/lib/confirm";
import { useDebouncedCallback, useUrlState } from "@/lib/use-url-state";
import { RISK_FILTERS, points, riskBadge } from "@/lib/admin/order-risk";
import { methodLabel } from "@/lib/payment-labels";
import { Loading } from "@/components/ui/loading";

const STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "PREPARING",
  "READY_TO_SHIP",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
  "REJECTED",
  "RETURN_REQUESTED",
  "RETURNED",
];
const label = (s: string) =>
  s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  });

/** Today's Dhaka calendar date, `YYYY-MM-DD`. */
const dhakaToday = () =>
  new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);

/** Statuses staff move many orders to at once; the server still checks each. */
const BULK_TARGETS = [
  "CONFIRMED",
  "PROCESSING",
  "READY_TO_SHIP",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

/** "Risk 35" / "High risk 60" for a score worth a look (D-91); nothing otherwise. */
function RiskBadge({ score }: { score?: number | null }) {
  const b = riskBadge(score);
  return b ? <Badge tone={b.tone}>{b.label}</Badge> : null;
}

function ExportOrders({ status }: { status: string }) {
  const [from, setFrom] = useState(dhakaToday);
  const [to, setTo] = useState(dhakaToday);
  const [run, state] = useExportOrdersMutation();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className="flex flex-wrap items-end gap-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setMessage(null);
        void run({ from, to, ...(status ? { status } : {}) })
          .unwrap()
          .then((csv) => {
            const url = URL.createObjectURL(
              new Blob([csv], { type: "text/csv;charset=utf-8" }),
            );
            const a = document.createElement("a");
            a.href = url;
            a.download = `nasch-orders-${from}-to-${to}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          })
          .catch((err) => setMessage(apiMessage(err, "Could not export")));
      }}
    >
      <label className="space-y-1">
        <span className="block text-cocoa/70">From (Dhaka day)</span>
        <Input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
      </label>
      <label className="space-y-1">
        <span className="block text-cocoa/70">To</span>
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </label>
      <Button type="submit" variant="outline" disabled={state.isLoading}>
        Export CSV
      </Button>
      {message ? (
        <p role="alert" className="w-full text-burgundy">
          {message}
        </p>
      ) : null}
    </form>
  );
}

export function OrderList() {
  // Filters, sort and page live in the address (D-109), so a view can be
  // refreshed, shared and linked to; the search box waits for typing to stop.
  const [url, setUrl] = useUrlState(ORDER_URL_DEFAULTS);
  const filter = filterOfUrl(url);
  const page = pageOf(url.page);
  const sort = asOrderSort(url.sort);
  const [q, setQ] = useState(url.searchTerm);
  const apply = (f: OrderFilter) => {
    const clean = cleanFilter(f);
    setUrl({ ...urlOfFilter(clean), page: "1" });
    setQ(clean.searchTerm ?? "");
  };
  const search = useDebouncedCallback((term: string) =>
    setUrl({ searchTerm: term.trim(), page: "1" }),
  );
  const setPage = (n: number) => setUrl({ page: String(n) });
  const sortBy = (a: OrderSort, b: OrderSort) =>
    setUrl({ sort: sort === a ? b : a, page: "1" });
  const { data, isLoading, isError, error } = useAdminOrdersQuery({
    page,
    filter,
    sort,
  });
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "orders.manage");
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState(BULK_TARGETS[0]);
  const [bulk, bulkState] = useBulkStatusMutation();
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const applyBulk = async () => {
    const ask = bulkStatusConfirm(target, picked.length);
    if (ask && !(await confirmAction(ask))) return;
    try {
      const r = await bulk({ ids: picked, status: target }).unwrap();
      bulkNotice(r);
      setPicked(stillPicked(r));
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Orders</h1>
        <div className="flex items-center gap-4">
          <Link href="/admin/blocklist" className="text-sm underline">
            Blocked contacts
          </Link>
          {may ? (
            <Button asChild size="sm">
              <Link href="/admin/orders/new">New order</Link>
            </Button>
          ) : null}
        </div>
      </div>
      <QueueBar applied={filter} onPick={apply} mayManage={may} />
      <form
        className="flex flex-wrap gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          apply({ ...filter, searchTerm: q });
        }}
      >
        <Input
          type="search"
          aria-label="Search orders"
          placeholder="Order number, phone or name"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            search(e.target.value);
          }}
          className="max-w-xs"
        />
        <Select
          aria-label="Status"
          value={filter.status ?? ""}
          onChange={(e) => apply({ ...filter, status: e.target.value })}
          className="w-48"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={filter.held === true}
            onChange={(e) => apply({ ...filter, held: e.target.checked })}
          />
          On hold only
        </label>
        <Select
          aria-label="Risk"
          value={filter.risk ?? ""}
          onChange={(e) => apply({ ...filter, risk: e.target.value })}
          className="w-52"
        >
          {RISK_FILTERS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
        {Object.keys(filter).length ? (
          <Button type="button" variant="ghost" onClick={() => apply({})}>
            Show all orders
          </Button>
        ) : null}
      </form>
      <MoreFilters
        key={JSON.stringify(filter)}
        applied={filter}
        onApply={(more) => apply({ ...filter, ...more })}
      />
      {/* Personal data in bulk: the API wants the export right too. */}
      {can(user, "customers.export") ? (
        <ExportOrders status={filter.status ?? ""} />
      ) : null}
      {may && picked.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-biscuit bg-ivory p-3 text-sm">
          <span>{picked.length} selected</span>
          <Select
            aria-label="Move selected to"
            className="w-48"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            {BULK_TARGETS.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </Select>
          <Button
            type="button"
            size="sm"
            disabled={bulkState.isLoading}
            onClick={() => void applyBulk()}
          >
            Move selected
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPicked([])}
          >
            Clear
          </Button>
        </div>
      ) : null}
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load orders")}
        </p>
      ) : null}
      {data ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-biscuit text-cocoa/70">
                <tr>
                  {may ? (
                    <th className="w-8">
                      <span className="sr-only">Select</span>
                    </th>
                  ) : null}
                  <th className="py-2">Order</th>
                  <th>Customer</th>
                  <SortHeader
                    label="Placed"
                    dir={
                      sort === "newest"
                        ? "descending"
                        : sort === "oldest"
                          ? "ascending"
                          : undefined
                    }
                    onSort={() => sortBy("newest", "oldest")}
                  />
                  <th>Status</th>
                  <SortHeader
                    label="Total"
                    align="end"
                    className="text-end"
                    dir={
                      sort === "totalHigh"
                        ? "descending"
                        : sort === "totalLow"
                          ? "ascending"
                          : undefined
                    }
                    onSort={() => sortBy("totalHigh", "totalLow")}
                  />
                </tr>
              </thead>
              <tbody>
                {data.data.map((o) => (
                  <tr key={o.id} className="border-b border-biscuit/60">
                    {may ? (
                      <td>
                        <input
                          type="checkbox"
                          className="size-4"
                          aria-label={`Select ${o.orderNumber}`}
                          checked={picked.includes(o.id)}
                          onChange={() => toggle(o.id)}
                        />
                      </td>
                    ) : null}
                    <td className="py-2">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="font-medium text-burgundy underline"
                      >
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td>
                      {o.customerName}
                      <span className="block text-cocoa/70">
                        {o.customerPhone}
                      </span>
                    </td>
                    <td>{when(o.placedAt)}</td>
                    <td className="space-x-1">
                      <Badge>{label(o.status)}</Badge>
                      {o.heldAt ? <Badge>On hold</Badge> : null}
                      <RiskBadge score={o.riskScore} />
                    </td>
                    <td className="text-end">{formatMoney(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.data.length === 0 ? <p>No orders match.</p> : null}
          <div className="flex items-center justify-between text-sm">
            <span>
              {data.meta.totalCount} orders · page {data.meta.pageNumber} of{" "}
              {Math.max(1, data.meta.totalPages)}
            </span>
            <span className="space-x-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function OrderDetail({ id }: { id: string }) {
  const user = useAppSelector((s) => s.auth.user);
  const may = can(user, "orders.manage");
  const { data: o, isLoading, isError, error } = useAdminOrderQuery(id);
  const [change, { isLoading: saving }] = useChangeOrderStatusMutation();
  const [cash, cashState] = useRecordCashMutation();
  const [hold, holdState] = useHoldOrderMutation();
  const [release, releaseState] = useReleaseHoldMutation();
  const [holdReason, setHoldReason] = useState("");
  const [addNote, noteState] = useAddOrderNoteMutation();
  const [staffNote, setStaffNote] = useState("");
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return <Loading />;
  if (isError || !o)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Order not found")}
      </p>
    );

  const go = async (status: string) => {
    setMessage(null);
    if (ENDING.has(status) && !note.trim()) {
      setMessage("Write a note first: it is required to cancel or reject.");
      return;
    }
    // Moves that message the customer ask first (D-109).
    const ask = statusConfirm(status, o.orderNumber);
    if (ask && !(await confirmAction(ask))) return;
    try {
      await change({ id, status, note: note.trim() || undefined }).unwrap();
      setNote("");
    } catch {
      // The notice says why (D-110).
    }
  };
  const a = o.shippingAddress;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">{o.orderNumber}</h1>
        <div className="flex items-center gap-3">
          <Link
            className="text-sm underline"
            href={`/admin/orders/${id}/print`}
          >
            Invoice &amp; packing slip
          </Link>
          {o.heldAt ? <Badge>On hold</Badge> : null}
          <RiskBadge score={o.riskScore} />
          <Badge>{label(o.status)}</Badge>
        </div>
      </div>
      <div className="grid gap-6 text-sm sm:grid-cols-3">
        <div>
          <h2 className="mb-1 font-medium">Customer</h2>
          <p>{o.customerName}</p>
          <p>{o.customerPhone}</p>
          {o.customerEmail ? <p>{o.customerEmail}</p> : null}
        </div>
        <div>
          <h2 className="mb-1 font-medium">Deliver to</h2>
          <p>
            {a.recipientName} · {a.phone}
          </p>
          <p>
            {[a.line1, a.area, a.landmark, a.postalCode]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
        <div>
          <h2 className="mb-1 font-medium">Payment</h2>
          <p>
            {methodLabel(o.paymentMethod)} · {label(o.paymentStatus)}
          </p>
          {o.couponCode ? <p>Coupon {o.couponCode}</p> : null}
          {o.deliveryDate ? (
            <p className="font-medium">
              Deliver on {o.deliveryDate.slice(0, 10)}
            </p>
          ) : null}
          {o.notes ? (
            <p className="mt-1 text-cocoa/70">Note: {o.notes}</p>
          ) : null}
          {o.isGift ? (
            <div className="mt-2 rounded border border-biscuit bg-cream p-2">
              <p className="font-medium">
                Gift for {o.shippingAddress.recipientName}, from{" "}
                {o.giftFrom || o.customerName}
              </p>
              {o.giftMessage ? (
                <p className="whitespace-pre-line text-cocoa/80">
                  “{o.giftMessage}”
                </p>
              ) : (
                <p className="text-cocoa/70">No card message.</p>
              )}
            </div>
          ) : null}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-biscuit text-cocoa/70">
            <tr>
              <th className="py-2">Item</th>
              <th>SKU</th>
              <th>Qty</th>
              <th className="text-end">Line</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id} className="border-b border-biscuit/60">
                <td className="py-2">
                  {i.productName}
                  {i.variantName ? ` · ${i.variantName}` : ""}
                </td>
                <td>{i.sku}</td>
                <td>{i.quantity}</td>
                <td className="text-end">{formatMoney(i.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="text-sm">
            <tr>
              <td colSpan={3} className="pt-2 text-end">
                Subtotal
              </td>
              <td className="pt-2 text-end">{formatMoney(o.subtotal)}</td>
            </tr>
            {Number(o.discountTotal) > 0 ? (
              <tr>
                <td colSpan={3} className="text-end">
                  Discount
                </td>
                <td className="text-end">−{formatMoney(o.discountTotal)}</td>
              </tr>
            ) : null}
            <tr>
              <td colSpan={3} className="text-end">
                Delivery
              </td>
              <td className="text-end">{formatMoney(o.deliveryFee) || "৳0"}</td>
            </tr>
            <tr className="font-semibold">
              <td colSpan={3} className="text-end">
                Total
              </td>
              <td className="text-end">{formatMoney(o.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {o.riskReasons && o.riskReasons.length > 0 ? (
        <section
          className="space-y-2 rounded-lg border border-biscuit bg-ivory p-5"
          aria-labelledby="risk"
        >
          <h2 id="risk" className="font-medium">
            Risk score {o.riskScore}
          </h2>
          <ul className="space-y-1 text-sm">
            {o.riskReasons.map((r) => (
              <li key={r.text} className="flex gap-3">
                <span
                  className={`w-10 shrink-0 text-end tabular-nums ${
                    r.points > 0 ? "text-burgundy" : "text-sage"
                  }`}
                >
                  {points(r.points)}
                </span>
                <span>{r.text}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-cocoa/70">
            From this phone&apos;s earlier orders and this order&apos;s details,
            worked out when it was placed. A call settles it; the customer does
            not see this.
          </p>
        </section>
      ) : null}

      <OrderBlockPanel order={o} mayManage={may} />

      {o.heldAt ? (
        <section
          className="space-y-2 rounded-lg border border-burgundy/40 bg-ivory p-5"
          aria-labelledby="held"
        >
          <h2 id="held" className="font-medium">
            On hold
          </h2>
          <p className="text-sm">{o.holdReason}</p>
          <p className="text-xs text-cocoa/70">
            Since {when(o.heldAt)}. It can be confirmed, cancelled or rejected,
            but not made up or sent until the hold is released. The customer
            does not see this.
          </p>
          {may ? (
            <Button
              type="button"
              size="sm"
              disabled={releaseState.isLoading}
              onClick={() => {
                setMessage(null);
                release({ id }).unwrap().catch(shownByNotice);
              }}
            >
              Release hold
            </Button>
          ) : null}
        </section>
      ) : may && o.canHold ? (
        <form
          className="flex flex-wrap items-center gap-2"
          aria-label="Put on hold"
          onSubmit={(e) => {
            e.preventDefault();
            setMessage(null);
            hold({ id, reason: holdReason.trim() })
              .unwrap()
              .then(() => setHoldReason(""))
              .catch(shownByNotice);
          }}
        >
          <Input
            className="max-w-md flex-1"
            aria-label="Reason for the hold (staff only)"
            placeholder="Why it waits: address check, suspected fake, customer reply…"
            value={holdReason}
            onChange={(e) => setHoldReason(e.target.value)}
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={holdState.isLoading || holdReason.trim().length < 3}
          >
            Put on hold
          </Button>
        </form>
      ) : null}

      {may && o.nextStatuses?.length ? (
        <section
          className="space-y-3 rounded-lg border border-biscuit bg-ivory p-5"
          aria-labelledby="act"
        >
          <h2 id="act" className="font-medium">
            Move this order
          </h2>
          <Textarea
            aria-label="Note (required to cancel or reject)"
            placeholder="Note (required to cancel or reject)"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {o.nextStatuses
                .filter((s) => !ENDING.has(s))
                .map((s) => (
                  <Button
                    key={s}
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={() => void go(s)}
                  >
                    {label(s)}
                  </Button>
                ))}
            </div>
            {/* Ending an order sits apart from moving it forward. */}
            <div className="flex flex-wrap gap-2">
              {o.nextStatuses
                .filter((s) => ENDING.has(s))
                .map((s) => (
                  <Button
                    key={s}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-burgundy/40 text-burgundy hover:border-burgundy hover:bg-burgundy/5"
                    disabled={saving}
                    onClick={() => void go(s)}
                  >
                    {s === "CANCELLED" ? "Cancel order" : "Reject order"}
                  </Button>
                ))}
            </div>
          </div>
        </section>
      ) : null}

      {may &&
      o.paymentMethod === "COD" &&
      o.paymentStatus === "UNPAID" &&
      ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(o.status) ? (
        <form
          className="space-y-3 rounded-lg border border-biscuit bg-ivory p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void cash({ id, reference: ref })
              .unwrap()
              .then(() => setRef(""))
              .catch(shownByNotice);
          }}
        >
          <h2 className="font-medium">Cash received</h2>
          <p className="text-sm text-cocoa/70">
            Record the {formatMoney(o.total)} collected on delivery, with the
            receipt or courier settlement reference.
          </p>
          <Input
            aria-label="Reference"
            placeholder="Receipt or settlement reference"
            value={ref}
            onChange={(e) => setRef(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={cashState.isLoading}>
            Record cash
          </Button>
        </form>
      ) : null}

      {can(user, "returns.manage") &&
      ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(o.status) ? (
        <StaffReturnForm order={o} />
      ) : null}

      {message ? (
        <p role="alert" className="text-sm text-burgundy">
          {message}
        </p>
      ) : null}

      {may ? (
        <form
          className="flex flex-wrap items-start gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (staffNote.trim().length < 2) return;
            void addNote({ id, note: staffNote.trim() })
              .unwrap()
              .then(() => setStaffNote(""))
              .catch(shownByNotice);
          }}
        >
          <Textarea
            aria-label="Staff note (never shown to the customer)"
            placeholder="Staff note (never shown to the customer)"
            rows={2}
            className="max-w-xl"
            value={staffNote}
            onChange={(e) => setStaffNote(e.target.value)}
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={noteState.isLoading || staffNote.trim().length < 2}
          >
            Add note
          </Button>
        </form>
      ) : null}

      <section aria-labelledby="tl">
        <h2 id="tl" className="mb-2 font-medium">
          Timeline
        </h2>
        <ol className="space-y-2 text-sm">
          {o.events.map((e, i) => (
            <li key={e.id ?? i} className="flex gap-3">
              <span className="w-40 shrink-0 text-cocoa/70">
                {when(e.createdAt)}
              </span>
              <span>
                {e.toStatus ? label(e.toStatus) : label(e.type)}
                {e.note ? ` — ${e.note}` : ""}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
