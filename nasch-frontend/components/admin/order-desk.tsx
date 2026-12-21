"use client";

import Link from "next/link";
import { useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/format";
import { localePath } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useAdminOrderQuery,
  useAdminOrdersQuery,
  useChangeOrderStatusMutation,
  useRecordCashMutation,
} from "@/lib/store/ops-api";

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

export function OrderList() {
  const { locale } = useLocale();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const { data, isLoading, isError, error } = useAdminOrdersQuery({
    page,
    status: status || undefined,
    q: term || undefined,
  });

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Orders</h1>
      <form
        className="flex flex-wrap gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setTerm(q.trim());
        }}
      >
        <Input
          aria-label="Search orders"
          placeholder="Order number, phone or name"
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
          className="w-48"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {isLoading ? <p role="status">Loading…</p> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load orders")}
        </p>
      ) : null}
      {data ? (
        <>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-biscuit text-cocoa/70">
              <tr>
                <th className="py-2">Order</th>
                <th>Customer</th>
                <th>Placed</th>
                <th>Status</th>
                <th className="text-end">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((o) => (
                <tr key={o.id} className="border-b border-biscuit/60">
                  <td className="py-2">
                    <Link
                      href={localePath(locale, `/admin/orders/${o.id}`)}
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
                  <td>
                    <Badge>{label(o.status)}</Badge>
                  </td>
                  <td className="text-end">{formatMoney(o.total, "en")}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return <p role="status">Loading…</p>;
  if (isError || !o)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Order not found")}
      </p>
    );

  const go = async (status: string) => {
    setMessage(null);
    try {
      await change({ id, status, note: note.trim() || undefined }).unwrap();
      setNote("");
    } catch (e) {
      setMessage(apiMessage(e, "Could not change the status"));
    }
  };
  const a = o.shippingAddress;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">{o.orderNumber}</h1>
        <Badge>{label(o.status)}</Badge>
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
            {label(o.paymentMethod)} · {label(o.paymentStatus)}
          </p>
          {o.couponCode ? <p>Coupon {o.couponCode}</p> : null}
          {o.notes ? (
            <p className="mt-1 text-cocoa/70">Note: {o.notes}</p>
          ) : null}
        </div>
      </div>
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
              <td className="text-end">{formatMoney(i.lineTotal, "en")}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="text-sm">
          <tr>
            <td colSpan={3} className="pt-2 text-end">
              Subtotal
            </td>
            <td className="pt-2 text-end">{formatMoney(o.subtotal, "en")}</td>
          </tr>
          {Number(o.discountTotal) > 0 ? (
            <tr>
              <td colSpan={3} className="text-end">
                Discount
              </td>
              <td className="text-end">
                −{formatMoney(o.discountTotal, "en")}
              </td>
            </tr>
          ) : null}
          <tr>
            <td colSpan={3} className="text-end">
              Delivery
            </td>
            <td className="text-end">
              {formatMoney(o.deliveryFee, "en") || "৳0"}
            </td>
          </tr>
          <tr className="font-semibold">
            <td colSpan={3} className="text-end">
              Total
            </td>
            <td className="text-end">{formatMoney(o.total, "en")}</td>
          </tr>
        </tfoot>
      </table>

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
          <div className="flex flex-wrap gap-2">
            {o.nextStatuses.map((s) => (
              <Button
                key={s}
                type="button"
                size="sm"
                variant={
                  s === "CANCELLED" || s === "REJECTED" ? "outline" : "primary"
                }
                disabled={saving}
                onClick={() => go(s)}
              >
                {label(s)}
              </Button>
            ))}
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
              .catch((err) =>
                setMessage(apiMessage(err, "Could not record the cash")),
              );
          }}
        >
          <h2 className="font-medium">Cash received</h2>
          <p className="text-sm text-cocoa/70">
            Record the {formatMoney(o.total, "en")} collected on delivery, with
            the receipt or courier settlement reference.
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

      {message ? (
        <p role="alert" className="text-sm text-burgundy">
          {message}
        </p>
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
