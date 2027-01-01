"use client";

import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BRAND_ART } from "@/lib/brand";
import { formatMoney } from "@/lib/format";
import { apiMessage } from "@/lib/store/base-api";
import { useSalesQuoteQuery } from "@/lib/store/quote-api";
import { usePublicSettingsQuery } from "@/lib/store/shop-api";
import { siteConfig } from "@/site.config";
import { Loading } from "@/components/ui/loading";

const day = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  });

/** A quote to print or save as PDF and send (M-71, D-103), like the invoice (D-34). */
export function QuotePrint({ id }: { id: string }) {
  const { data: q, isLoading, isError, error } = useSalesQuoteQuery(id);
  const { data: settings } = usePublicSettingsQuery();
  if (isLoading) return <Loading />;
  if (isError || !q)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Quote not found")}
      </p>
    );
  const shop =
    (settings?.["store.name"] as string | null) || siteConfig.brand.name;
  const contact = [
    settings?.["store.supportPhone"],
    settings?.["store.supportEmail"],
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="font-display text-3xl font-semibold">
          Quote {q.ref}
          <span className="ms-3 align-middle text-base font-normal text-cocoa/70">
            {q.status === "ORDERED" && q.order ? (
              <>
                Ordered as{" "}
                <Link
                  className="underline"
                  href={`/admin/orders/${q.order.id}`}
                >
                  {q.order.orderNumber}
                </Link>
              </>
            ) : (
              q.status.toLowerCase()
            )}
          </span>
        </h1>
        <div className="flex gap-2">
          {q.status === "OPEN" ? (
            <Button asChild variant="outline">
              <Link href={`/admin/quotes/${q.id}/order`}>Order it</Link>
            </Button>
          ) : null}
          <Button type="button" onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </div>
      <article className="space-y-6 rounded-lg border border-biscuit bg-white p-8 text-sm text-black print:rounded-none print:border-0 print:p-0">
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
            <p className="text-lg font-semibold">Quotation</p>
            <p>{q.ref}</p>
            <p>{day(q.createdAt)}</p>
          </div>
        </header>
        <div>
          <p className="font-medium">For</p>
          <p>{q.lead.company || q.lead.name}</p>
          {q.lead.company ? <p>{q.lead.name}</p> : null}
          <p>{q.lead.phone.replace(/^\+88/, "")}</p>
          {q.lead.email ? <p>{q.lead.email}</p> : null}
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
            {q.lines.map((l) => (
              <tr key={l.variantId} className="border-b border-black/10">
                <td className="py-1">
                  {l.productName}
                  {l.variantName ? ` · ${l.variantName}` : ""}
                </td>
                <td>{l.sku}</td>
                <td className="text-end">{formatMoney(l.unitPrice)}</td>
                <td className="text-end">{l.quantity}</td>
                <td className="text-end">{formatMoney(l.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} className="pt-2 text-end">
                Subtotal
              </td>
              <td className="pt-2 text-end">{formatMoney(q.subtotal)}</td>
            </tr>
            {q.discountPercent ? (
              <tr>
                <td colSpan={4} className="text-end">
                  Bulk discount ({q.discountPercent}%)
                </td>
                <td className="text-end">−{formatMoney(q.discountTotal)}</td>
              </tr>
            ) : null}
            <tr className="font-semibold">
              <td colSpan={4} className="text-end">
                Total before delivery
              </td>
              <td className="text-end">{formatMoney(q.total)}</td>
            </tr>
          </tfoot>
        </table>
        {q.note ? <p className="whitespace-pre-line">{q.note}</p> : null}
        <p>
          Valid until {day(q.validUntil)} at these prices. Delivery is charged
          by the delivery address. Payment: cash on delivery.
        </p>
      </article>
    </div>
  );
}
