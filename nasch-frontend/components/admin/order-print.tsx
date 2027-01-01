"use client";

import Image from "next/image";
import { Button } from "@/components/ui/button";
import { BRAND_ART } from "@/lib/brand";
import { formatMoney } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import { useAdminOrderQuery } from "@/lib/store/ops-api";
import { usePublicSettingsQuery } from "@/lib/store/shop-api";
import { methodLabel } from "@/lib/payment-labels";
import { siteConfig } from "@/site.config";
import { Loading } from "@/components/ui/loading";

const label = (s: string) =>
  s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    dateStyle: "medium",
    timeZone: "Asia/Dhaka",
  });

/**
 * Invoice and packing slip for one order, printed by the browser (D-34): the
 * browser already shapes Bengali text correctly, which a server PDF library
 * would need embedded fonts for. Each sheet starts on a new page.
 */
export function OrderPrint({ id }: { id: string }) {
  const { data: o, isLoading, isError, error } = useAdminOrderQuery(id);
  const { data: settings } = usePublicSettingsQuery();
  if (isLoading) return <Loading />;
  if (isError || !o)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Order not found")}
      </p>
    );
  const shop =
    (settings?.["store.name"] as string | null) || siteConfig.brand.name;
  const phone = settings?.["store.supportPhone"] as string | null;
  const email = settings?.["store.supportEmail"] as string | null;
  const a = o.shippingAddress;
  const address = [a.line1, a.area, a.landmark, a.postalCode]
    .filter(Boolean)
    .join(", ");
  const contact = [phone, email].filter(Boolean).join(" · ");

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between print:hidden">
        <h1 className="font-display text-3xl font-semibold">
          {o.orderNumber}: invoice &amp; packing slip
          {o.isGift ? " & gift card" : ""}
        </h1>
        <Button type="button" onClick={() => window.print()}>
          Print
        </Button>
      </div>

      <article className="space-y-6 rounded-lg border border-biscuit bg-white p-8 text-sm text-black print:rounded-none print:border-0 print:p-0">
        {o.isGift ? (
          <p className="border-2 border-black p-2 text-center font-semibold">
            GIFT: keep this invoice out of the parcel. File it, or give it to
            the customer, {o.customerName}.
          </p>
        ) : null}
        <header className="flex justify-between gap-6">
          <div>
            <Image
              src={BRAND_ART.logo.src}
              width={BRAND_ART.logo.width}
              height={BRAND_ART.logo.height}
              alt={shop}
              unoptimized
              loading="eager"
              className="mb-2 h-20 w-auto"
            />
            {contact ? <p>{contact}</p> : null}
          </div>
          <div className="text-end">
            <p className="text-lg font-semibold">Invoice</p>
            <p>{o.orderNumber}</p>
            <p>{day(o.placedAt)}</p>
          </div>
        </header>
        <div className="grid grid-cols-2 gap-6">
          <div>
            <p className="font-medium">Bill to</p>
            <p>{o.customerName}</p>
            <p>{o.customerPhone}</p>
            {o.customerEmail ? <p>{o.customerEmail}</p> : null}
          </div>
          <div>
            <p className="font-medium">Deliver to</p>
            <p>
              {a.recipientName} · {a.phone}
            </p>
            <p>{address}</p>
          </div>
        </div>
        <table className="w-full text-left">
          <thead className="border-b border-black/40">
            <tr>
              <th className="py-1">Item</th>
              <th>SKU</th>
              <th className="text-end">Price</th>
              <th className="text-end">Qty</th>
              <th className="text-end">Amount</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id} className="border-b border-black/10">
                <td className="py-1">
                  {i.productName}
                  {i.variantName ? ` · ${i.variantName}` : ""}
                </td>
                <td>{i.sku}</td>
                <td className="text-end">{formatMoney(i.unitPrice)}</td>
                <td className="text-end">{i.quantity}</td>
                <td className="text-end">{formatMoney(i.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="ms-auto max-w-xs space-y-1">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatMoney(o.subtotal)}</dd>
          </div>
          {Number(o.discountTotal) > 0 ? (
            <div className="flex justify-between">
              <dt>Discount{o.couponCode ? ` (${o.couponCode})` : ""}</dt>
              <dd>−{formatMoney(o.discountTotal)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt>Delivery</dt>
            <dd>{formatMoney(o.deliveryFee)}</dd>
          </div>
          <div className="flex justify-between border-t border-black/40 pt-1 font-semibold">
            <dt>Total</dt>
            <dd>{formatMoney(o.total)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Payment</dt>
            <dd>
              {methodLabel(o.paymentMethod)} · {label(o.paymentStatus)}
            </dd>
          </div>
        </dl>
      </article>

      <article className="space-y-6 rounded-lg border border-biscuit bg-white p-8 text-sm text-black print:break-before-page print:rounded-none print:border-0 print:p-0">
        <header className="flex justify-between gap-6">
          <p className="font-display text-2xl font-semibold">{shop}</p>
          <div className="text-end">
            <p className="text-lg font-semibold">Packing slip</p>
            <p className="text-2xl font-bold">{o.orderNumber}</p>
          </div>
        </header>
        <div className="grid grid-cols-2 gap-6">
          <div>
            <p className="font-medium">Deliver to</p>
            <p className="text-base">{a.recipientName}</p>
            <p className="text-base">{a.phone}</p>
            <p>{address}</p>
          </div>
          <div>
            {o.deliveryDate ? (
              <p className="text-base font-semibold">
                Deliver on {o.deliveryDate.slice(0, 10)}
              </p>
            ) : null}
            {o.paymentMethod === "COD" && o.paymentStatus === "UNPAID" ? (
              <p className="text-base font-semibold">
                Collect {formatMoney(o.total)} cash
              </p>
            ) : (
              <p>Paid: collect nothing</p>
            )}
            {o.notes ? <p className="mt-2">Customer note: {o.notes}</p> : null}
          </div>
        </div>
        <table className="w-full text-left">
          <thead className="border-b border-black/40">
            <tr>
              <th className="w-8 py-1">✓</th>
              <th>Item</th>
              <th>SKU</th>
              <th className="text-end">Qty</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id} className="border-b border-black/10">
                <td className="py-2">☐</td>
                <td>
                  {i.productName}
                  {i.variantName ? ` · ${i.variantName}` : ""}
                </td>
                <td>{i.sku}</td>
                <td className="text-end text-base font-semibold">
                  {i.quantity}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {o.isGift ? (
          <p className="font-semibold">
            Gift: put the card in the box, no invoice.
          </p>
        ) : null}
      </article>

      {o.isGift ? (
        <article className="mx-auto max-w-md rounded-lg border border-biscuit bg-white p-10 text-center text-black print:break-before-page print:border-black">
          <p className="font-display text-xl">For {a.recipientName}</p>
          {o.giftMessage ? (
            <p className="mt-6 whitespace-pre-line font-display text-lg leading-relaxed">
              {o.giftMessage}
            </p>
          ) : null}
          <p className="mt-6">With love from {o.giftFrom || o.customerName}</p>
          <p className="mt-8 text-xs">{shop}</p>
        </article>
      ) : null}
    </div>
  );
}
