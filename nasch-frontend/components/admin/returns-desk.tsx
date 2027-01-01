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
import { useAppSelector } from "@/lib/store/hooks";
import {
  useAdminReturnQuery,
  useOpenStaffReturnMutation,
  useReturnActionMutation,
  useReturnsQuery,
  type AdminOrder,
} from "@/lib/store/ops-api";
import { methodLabel } from "@/lib/payment-labels";
import { Loading } from "@/components/ui/loading";
import { useUrlState } from "@/lib/use-url-state";

const RETURN_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "RECEIVED",
  "COMPLETED",
  "REJECTED",
];
const REASONS = [
  "DAMAGED",
  "WRONG_ITEM",
  "NOT_AS_DESCRIBED",
  "CHANGED_MIND",
  "DELIVERY_FAILED",
];
const SHOP_FAULT = ["DAMAGED", "WRONG_ITEM"];
const METHODS = ["CASH", "BKASH_MANUAL", "NAGAD_MANUAL", "BANK_TRANSFER"];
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

const URL_DEFAULTS = { status: "REQUESTED" };

export function ReturnsDesk() {
  // The status is in the address (D-109): the console home links here.
  const [url, setUrl] = useUrlState(URL_DEFAULTS);
  const status = url.status;
  const setStatus = (v: string) => setUrl({ status: v });
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading, isError, error } = useReturnsQuery(status);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Returns</h1>
        <Select
          aria-label="Status"
          className="w-48"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setOpen(null);
          }}
        >
          <option value="">All</option>
          {RETURN_STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
      </div>
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load returns")}
        </p>
      ) : null}
      {data && data.length === 0 ? (
        <p className="text-cocoa/70">No returns here.</p>
      ) : null}
      {data && data.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-biscuit text-cocoa/70">
              <tr>
                <th className="py-2">Opened</th>
                <th>Order</th>
                <th>Customer</th>
                <th>Reason</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id} className="border-b border-biscuit/60">
                  <td className="py-2">{when(r.createdAt)}</td>
                  <td>
                    <Link
                      className="underline"
                      href={`/admin/orders/${r.orderId}`}
                    >
                      {r.order.orderNumber}
                    </Link>
                  </td>
                  <td>{r.order.customerName}</td>
                  <td>
                    {label(r.reason)}
                    {r.openedByStaff ? " (staff)" : ""}
                  </td>
                  <td>
                    <Badge>{label(r.status)}</Badge>
                  </td>
                  <td className="text-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-expanded={open === r.id}
                      onClick={() => setOpen(open === r.id ? null : r.id)}
                    >
                      {open === r.id ? "Close" : "Open"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {open ? <ReturnDetail key={open} id={open} /> : null}
    </div>
  );
}

function ReturnDetail({ id }: { id: string }) {
  const user = useAppSelector((s) => s.auth.user);
  const mayRefund = can(user, "payments.refund");
  const { data: r, isLoading, isError, error } = useAdminReturnQuery(id);
  const [act, state] = useReturnActionMutation();
  const [note, setNote] = useState("");
  const [refundDelivery, setRefundDelivery] = useState(false);
  const [restock, setRestock] = useState<Record<string, boolean>>({});
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return <Loading />;
  if (isError || !r)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Return not found")}
      </p>
    );

  const run = async (
    action: "approve" | "reject" | "receive" | "complete",
    body: object,
  ) => {
    setMessage(null);
    try {
      await act({ id, action, body }).unwrap();
      setNote("");
    } catch {
      // The notice says why (D-110).
    }
  };
  const lineOf = (orderItemId: string) =>
    r.order.items.find((l) => l.id === orderItemId);
  const owed = Number(r.refundDue) > 0;

  return (
    <section
      className="space-y-5 rounded-lg border border-biscuit bg-ivory p-5"
      aria-labelledby="ret"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ret" className="font-display text-xl font-semibold">
          Return for {r.order.orderNumber}
        </h2>
        <Badge>{label(r.status)}</Badge>
      </div>
      <p className="text-sm">
        {label(r.reason)}
        {r.note ? ` — “${r.note}”` : ""}
      </p>
      {r.decisionNote ? (
        <p className="text-sm text-cocoa/70">Decision: {r.decisionNote}</p>
      ) : null}
      <ul className="space-y-1 text-sm">
        {r.items.map((i) => {
          const line = lineOf(i.orderItemId);
          return (
            <li key={i.id} className="flex flex-wrap items-center gap-3">
              <span>
                {line?.productName}
                {line?.variantName ? ` · ${line.variantName}` : ""} ×{" "}
                {i.quantity}
              </span>
              {r.status === "APPROVED" ? (
                <label className="flex items-center gap-1 text-cocoa/80">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={!!restock[i.id]}
                    onChange={(e) =>
                      setRestock({ ...restock, [i.id]: e.target.checked })
                    }
                  />
                  Fit to sell again
                </label>
              ) : null}
              {i.restocked ? (
                <span className="text-cocoa/70">(back in stock)</span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {r.status === "APPROVED" ? (
        <p className="text-xs text-cocoa/70">
          Perishable items are never put back on sale, whatever you tick.
        </p>
      ) : null}

      {r.status === "REQUESTED" ? (
        <div className="space-y-3">
          {SHOP_FAULT.includes(r.reason) ? (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={refundDelivery}
                onChange={(e) => setRefundDelivery(e.target.checked)}
              />
              Refund the delivery fee too
            </label>
          ) : null}
          <Textarea
            aria-label="Note (required to reject)"
            placeholder="Note (required to reject)"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={state.isLoading}
              onClick={() =>
                run("approve", {
                  refundDelivery,
                  ...(note.trim() ? { note: note.trim() } : {}),
                })
              }
            >
              Approve
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={state.isLoading}
              onClick={() => run("reject", { note })}
            >
              Reject
            </Button>
          </div>
        </div>
      ) : null}

      {r.status === "APPROVED" ? (
        <Button
          type="button"
          size="sm"
          disabled={state.isLoading}
          onClick={() =>
            run("receive", {
              items: r.items.map((i) => ({
                returnItemId: i.id,
                restock: !!restock[i.id],
              })),
            })
          }
        >
          Goods received
        </Button>
      ) : null}

      {r.status === "RECEIVED" ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run("complete", owed ? { method, reference } : {});
          }}
        >
          <p className="text-sm">
            Refund due: <strong>{formatMoney(r.refundDue)}</strong>
            {owed ? "" : " (nothing was paid, so nothing to refund)"}
          </p>
          {owed && !mayRefund ? (
            <p className="text-sm text-burgundy">
              Recording a refund needs the “Refund payments” permission.
            </p>
          ) : null}
          {owed && mayRefund ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                aria-label="Refunded by"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {methodLabel(m)}
                  </option>
                ))}
              </Select>
              <Input
                aria-label="Reference"
                placeholder="Transaction or receipt reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          ) : null}
          {!owed || mayRefund ? (
            <Button type="submit" size="sm" disabled={state.isLoading}>
              {owed ? "Record refund and complete" : "Complete return"}
            </Button>
          ) : null}
        </form>
      ) : null}

      {(r.refunds ?? []).map((f) => (
        <p key={f.id} className="text-sm">
          Refunded {formatMoney(f.amount)} by {methodLabel(f.method)}
          {f.reference ? ` (${f.reference})` : ""} on {when(f.createdAt)}
        </p>
      ))}

      {message ? (
        <p role="alert" className="text-sm text-burgundy">
          {message}
        </p>
      ) : null}
    </section>
  );
}

/** Staff open a return from the order page: a failed delivery or a complaint. */
export function StaffReturnForm({ order }: { order: AdminOrder }) {
  const [openReturn, state] = useOpenStaffReturnMutation();
  const [reason, setReason] = useState(
    order.status === "DELIVERED" ? "DAMAGED" : "DELIVERY_FAILED",
  );
  const [note, setNote] = useState("");
  const [qty, setQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(order.items.map((i) => [i.id, i.quantity])),
  );
  const [message, setMessage] = useState<string | null>(null);
  const reasons = REASONS.filter(
    (r) => !(r === "DELIVERY_FAILED" && order.status === "DELIVERED"),
  );
  return (
    <form
      className="space-y-3 rounded-lg border border-biscuit bg-ivory p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const items = Object.entries(qty)
          .filter(([, q]) => q > 0)
          .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
        if (items.length === 0) {
          setMessage("Choose at least one item");
          return;
        }
        setMessage(null);
        void openReturn({
          orderId: order.id,
          body: {
            reason,
            ...(note.trim() ? { note: note.trim() } : {}),
            items,
          },
        })
          .unwrap()
          .catch(shownByNotice);
      }}
    >
      <h2 className="font-medium">Open a return</h2>
      <Select
        aria-label="Reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      >
        {reasons.map((r) => (
          <option key={r} value={r}>
            {label(r)}
          </option>
        ))}
      </Select>
      {order.items.map((i) => (
        <label
          key={i.id}
          className="flex items-center justify-between gap-3 text-sm"
        >
          <span>
            {i.productName}
            {i.variantName ? ` · ${i.variantName}` : ""}
          </span>
          <Select
            className="w-24"
            value={qty[i.id]}
            onChange={(e) => setQty({ ...qty, [i.id]: Number(e.target.value) })}
          >
            {Array.from({ length: i.quantity + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </label>
      ))}
      <Textarea
        aria-label="Note"
        placeholder="What happened"
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {message ? (
        <p role="alert" className="text-sm text-burgundy">
          {message}
        </p>
      ) : null}
      <Button type="submit" size="sm" disabled={state.isLoading}>
        Open return
      </Button>
    </form>
  );
}
