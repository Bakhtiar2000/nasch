"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ReturnRequest } from "@/components/cart/return-request";
import { recallOrderRaw } from "@/lib/cart/token";
import { normalisePhone } from "@/lib/auth.schema";
import { formatMoney } from "@/lib/format";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useCancelMyOrderMutation,
  useMyOrderQuery,
  useTrackOrderQuery,
} from "@/lib/store/shop-api";
import { apiMessage } from "@/lib/store/base-api";
import type { OrderView } from "@/lib/cart/types";
import { t } from "@/lib/messages";

function Details({
  order,
  justPlaced,
  mine,
  titled,
}: {
  order: OrderView;
  justPlaced: boolean;
  mine: boolean;
  titled?: boolean;
}) {
  const [cancel, cancelState] = useCancelMyOrderMutation();
  const statuses = t.order.statuses as Record<string, string>;
  const a = order.shippingAddress;
  // Under a page banner the page already has its h1.
  const H = titled ? "h2" : "h1";
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        {justPlaced ? (
          <H className="font-display text-3xl font-semibold">
            {t.order.thanks}
          </H>
        ) : titled ? null : (
          <h1 className="font-display text-3xl font-semibold">
            {t.order.trackTitle}
          </h1>
        )}
        <p>
          {t.order.number}: <strong>{order.orderNumber}</strong>
        </p>
        <p>
          {t.order.status}:{" "}
          <strong>{statuses[order.status] ?? order.status}</strong>
        </p>
        {order.deliveryDate ? (
          <p>
            {t.checkout.deliveryDate}:{" "}
            <strong>
              {new Date(order.deliveryDate).toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              })}
            </strong>
          </p>
        ) : null}
        {justPlaced ? <p className="text-cocoa/80">{t.order.next}</p> : null}
      </div>

      <ul className="divide-y divide-biscuit rounded-lg border border-biscuit bg-ivory">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-4 p-4 text-sm">
            <span>
              {i.productName}
              {i.variantName ? (
                <span className="text-cocoa/70"> · {i.variantName}</span>
              ) : null}
              <span className="block text-cocoa/70">× {i.quantity}</span>
            </span>
            <span>{formatMoney(i.lineTotal)}</span>
          </li>
        ))}
      </ul>

      <dl className="max-w-sm space-y-1 text-sm">
        <div className="flex justify-between">
          <dt>{t.checkout.subtotal}</dt>
          <dd>{formatMoney(order.subtotal)}</dd>
        </div>
        {Number(order.discountTotal) > 0 ? (
          <div className="flex justify-between">
            <dt>{t.checkout.discount}</dt>
            <dd>−{formatMoney(order.discountTotal)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between">
          <dt>{t.checkout.deliveryFee}</dt>
          <dd>
            {Number(order.deliveryFee) === 0
              ? t.checkout.free
              : formatMoney(order.deliveryFee)}
          </dd>
        </div>
        <div className="flex justify-between border-t border-biscuit pt-2 text-base font-semibold">
          <dt>{t.checkout.total}</dt>
          <dd>{formatMoney(order.total)}</dd>
        </div>
      </dl>

      <div className="grid gap-6 text-sm sm:grid-cols-2">
        <div>
          <h2 className="mb-1 font-medium">{t.order.deliverTo}</h2>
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
          <h2 className="mb-1 font-medium">{t.order.payment}</h2>
          <p>{t.order.paymentCod}</p>
          <p className="text-cocoa/70">
            {order.paymentStatus === "UNPAID"
              ? t.order.unpaid
              : order.paymentStatus}
          </p>
        </div>
      </div>

      {mine && order.status === "PENDING" ? (
        <div className="space-y-2">
          <Button
            type="button"
            variant="outline"
            disabled={cancelState.isLoading}
            onClick={() => void cancel(order.orderNumber)}
          >
            {t.order.cancel}
          </Button>
          {cancelState.isError ? (
            <p role="alert" className="text-sm text-burgundy">
              {apiMessage(cancelState.error, t.errors.generic)}
            </p>
          ) : null}
        </div>
      ) : null}

      {mine &&
      ["DELIVERED", "RETURN_REQUESTED", "RETURNED"].includes(order.status) ? (
        <ReturnRequest order={order} />
      ) : null}

      <Button asChild variant="outline">
        <Link href="/shop">{t.cart.keepShopping}</Link>
      </Button>
    </div>
  );
}

/**
 * An order by number and the phone it was placed with. Right after checkout
 * the phone is remembered for this tab, so the confirmation opens directly;
 * the signed link in the order SMS carries a token instead of the phone.
 */
export function OrderPanel({
  number,
  token,
  titled,
}: {
  number?: string;
  token?: string;
  /** The page shows the title in its banner (the tracking page). */
  titled?: boolean;
}) {
  const [typed, setTyped] = useState<{ number: string; phone: string } | null>(
    null,
  );
  const [form, setForm] = useState({ number: number ?? "", phone: "" });
  const [bad, setBad] = useState(false);
  // The phone remembered for this tab right after checkout (null on the server).
  const raw = useSyncExternalStore(
    () => () => undefined,
    recallOrderRaw,
    () => null,
  );
  const remembered = useMemo(() => {
    try {
      const v = raw
        ? (JSON.parse(raw) as { number: string; phone: string })
        : null;
      // Only the confirmation page (/order/<number>) opens straight from it;
      // the tracking page always asks, or it would greet a returning shopper
      // with "your order is placed" for whatever this tab bought last.
      return v && number && v.number === number ? v : null;
    } catch {
      return null;
    }
  }, [raw, number]);
  const user = useAppSelector((s) => s.auth.user);
  const own = useMyOrderQuery(number ?? "", { skip: !user || !number });
  const linked = number && token ? { number, t: token } : null;
  const lookup = typed ?? remembered ?? linked;
  const justPlaced = !typed && !!remembered;

  const result = useTrackOrderQuery(lookup ?? { number: "" }, {
    skip: !lookup,
  });

  if (own.data)
    return (
      <Details order={own.data} justPlaced={justPlaced} mine titled={titled} />
    );
  if (lookup && result.data)
    return (
      <Details
        order={result.data}
        justPlaced={justPlaced}
        mine={false}
        titled={titled}
      />
    );
  if (lookup && result.isLoading)
    return <p role="status">{t.common.loading}</p>;

  return (
    <form
      className="max-w-md space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const phone = normalisePhone(form.phone);
        if (!phone || !form.number.trim()) return setBad(true);
        setBad(false);
        setTyped({
          number: form.number.trim().toUpperCase(),
          phone: `+88${phone}`,
        });
      }}
    >
      {titled ? null : (
        <>
          <h1 className="font-display text-3xl font-semibold">
            {t.order.trackTitle}
          </h1>
          <p className="text-cocoa/80">{t.order.trackHint}</p>
        </>
      )}
      <Field id="tn" label={t.order.number}>
        <Input
          id="tn"
          value={form.number}
          onChange={(e) => setForm({ ...form, number: e.target.value })}
          placeholder="NSC-1001"
        />
      </Field>
      <Field
        id="tp"
        label={t.checkout.phone}
        error={bad ? t.errors.phone : undefined}
      >
        <Input
          id="tp"
          inputMode="tel"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
      </Field>
      {result.isError ? (
        <p role="alert" className="text-sm text-burgundy">
          {t.order.notFound}
        </p>
      ) : null}
      <Button type="submit" className="w-full sm:w-auto">
        {t.order.find}
      </Button>
    </form>
  );
}
