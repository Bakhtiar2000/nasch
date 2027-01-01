"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  ORDER_CHANNELS,
  addLine,
  linesProblem,
  staffOrderBody,
  type OrderChannel,
  type StaffLine,
} from "@/lib/admin/staff-order";
import {
  EMPTY_GIFT,
  checkoutSchema,
  type CheckoutValues,
} from "@/lib/checkout.schema";
import { formatMoney } from "@/lib/format";
import { t } from "@/lib/messages";
import {
  useDistrictsQuery,
  useDivisionsQuery,
  useThanasQuery,
} from "@/lib/store/shop-api";
import {
  useCatalogueProductQuery,
  useCatalogueSearchQuery,
  useEnterOrderMutation,
} from "@/lib/store/staff-order-api";
import { useOrderQuoteMutation } from "@/lib/store/quote-api";
import { localPhone, quoteOrderBody, type QuoteView } from "@/lib/admin/quotes";
import { Loading } from "@/components/ui/loading";

const card = "space-y-4 rounded-lg border border-biscuit bg-ivory p-5";

/** Pick a product from the live catalogue, then one of its variants. */
export function ItemPicker({ onPick }: { onPick: (line: StaffLine) => void }) {
  const [q, setQ] = useState("");
  const [slug, setSlug] = useState<string | null>(null);
  const term = useDeferredValue(q).trim();
  const found = useCatalogueSearchQuery(term, { skip: term.length < 2 });
  const product = useCatalogueProductQuery(slug ?? "", { skip: !slug });

  if (slug)
    return (
      <div className="space-y-2">
        {!product.data ? (
          <Loading />
        ) : (
          <>
            <p className="text-sm font-medium">{product.data.name}</p>
            <ul className="divide-y divide-biscuit rounded border border-biscuit bg-white text-sm">
              {product.data.variants.map((v) => {
                const options = v.options.map((o) => o.value).join(" · ");
                return (
                  <li key={v.id}>
                    <button
                      type="button"
                      disabled={!v.inStock}
                      className="w-full px-3 py-2 text-start hover:bg-cream disabled:opacity-50"
                      onClick={() => {
                        onPick({
                          variantId: v.id,
                          label: [product.data!.name, options]
                            .filter(Boolean)
                            .join(" · "),
                          price: v.price,
                          quantity: 1,
                        });
                        setSlug(null);
                        setQ("");
                      }}
                    >
                      {options || v.sku} · {formatMoney(v.price)}
                      {v.inStock ? "" : " · sold out"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={() => setSlug(null)}
        >
          Back to search
        </Button>
      </div>
    );

  return (
    <div className="space-y-2">
      <Input
        type="search"
        aria-label="Find a product"
        placeholder="Find a product by name"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {term.length >= 2 && found.data ? (
        <ul className="max-h-56 overflow-y-auto rounded border border-biscuit bg-white text-sm">
          {found.data.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-start hover:bg-cream"
                onClick={() => setSlug(p.slug)}
              >
                {p.name}{" "}
                <span className="text-cocoa/70">
                  {p.price ? formatMoney(p.price) : ""}
                  {p.inStock ? "" : " · sold out"}
                </span>
              </button>
            </li>
          ))}
          {found.data.length === 0 ? (
            <li className="px-3 py-2 text-cocoa/70">No product matches.</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

const newKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

/**
 * An order taken by phone or chat (M-66, D-97). The API prices it, claims
 * stock and checks coupons and delivery days exactly as checkout does; the
 * customer gets the usual confirmation message.
 */
/**
 * A console order (M-66, D-97). With a quote (M-71, D-103) the items, prices
 * and discount are the quote's, there is no coupon, and the customer starts
 * as the lead.
 */
export function OrderEntry({ quote }: { quote?: QuoteView } = {}) {
  const router = useRouter();
  const [channel, setChannel] = useState<OrderChannel>("PHONE");
  const [lines, setLines] = useState<StaffLine[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  // One key per order being entered: a double click places it once.
  const [key] = useState(newKey);
  const [enter, entering] = useEnterOrderMutation();
  const [orderQuote, ordering] = useOrderQuoteMutation();
  const busy = entering.isLoading || ordering.isLoading;
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      customerName: quote ? quote.lead.company || quote.lead.name : "",
      customerPhone: quote ? localPhone(quote.lead.phone) : "",
      customerEmail: quote?.lead.email ?? "",
      divisionId: "",
      districtId: "",
      thanaId: "",
      line1: "",
      area: "",
      landmark: "",
      postalCode: "",
      couponCode: "",
      deliveryDate: "",
      notes: "",
      ...EMPTY_GIFT,
    },
  });
  const divisionId = useWatch({ control, name: "divisionId" });
  const districtId = useWatch({ control, name: "districtId" });
  const divisions = useDivisionsQuery();
  const districts = useDistrictsQuery(divisionId, { skip: !divisionId });
  const thanas = useThanasQuery(districtId, { skip: !districtId });
  const err = (k: keyof CheckoutValues) => {
    const m = errors[k]?.message;
    return m ? ((t.errors as Record<string, string>)[m] ?? m) : undefined;
  };

  const submit = handleSubmit(async (values) => {
    if (quote) {
      setProblem(null);
      try {
        const o = await orderQuote({
          id: quote.id,
          body: quoteOrderBody(values, channel),
          key,
        }).unwrap();
        router.push(`/admin/orders/${o.id}`);
      } catch {
        // The notice says why (D-110).
      }
      return;
    }
    const bad = linesProblem(lines);
    if (bad) {
      setProblem(bad);
      return;
    }
    setProblem(null);
    try {
      const o = await enter({
        body: staffOrderBody(values, channel, lines),
        key,
      }).unwrap();
      router.push(`/admin/orders/${o.id}`);
    } catch {
      // The notice says why (D-110).
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">
          {quote ? `Order quote ${quote.ref}` : "New order"}
        </h1>
        <Link
          href={quote ? `/admin/quotes/${quote.id}` : "/admin/orders"}
          className="text-sm underline"
        >
          {quote ? "Back to the quote" : "Back to orders"}
        </Link>
      </div>
      <p className="max-w-2xl text-sm text-cocoa/70">
        {quote
          ? "The items, prices and discount are the quote's. If a price has changed since, the order is refused: make a new quote. Stock and delivery days are checked as at checkout, and the lead is marked converted."
          : "For orders taken by phone, chat or in the shop. Prices, stock, coupons and delivery days are checked exactly as at checkout, and the customer gets the usual confirmation. Cash on delivery."}
      </p>

      <section className={card} aria-labelledby="entry-items">
        <h2 id="entry-items" className="font-medium">
          Items
        </h2>
        {quote ? (
          <QuoteLines quote={quote} />
        ) : (
          <ItemPicker onPick={(l) => setLines((ls) => addLine(ls, l))} />
        )}
        {quote ? null : lines.length ? (
          <ul className="divide-y divide-biscuit text-sm">
            {lines.map((l) => (
              <li
                key={l.variantId}
                className="flex flex-wrap items-center gap-3 py-2"
              >
                <span className="min-w-0 flex-1">
                  {l.label}{" "}
                  <span className="text-cocoa/70">{formatMoney(l.price)}</span>
                </span>
                <Input
                  aria-label={`Quantity of ${l.label}`}
                  inputMode="numeric"
                  className="w-20"
                  value={String(l.quantity)}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, "")) || 0;
                    setLines((ls) =>
                      ls.map((x) =>
                        x.variantId === l.variantId ? { ...x, quantity: n } : x,
                      ),
                    );
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setLines((ls) =>
                      ls.filter((x) => x.variantId !== l.variantId),
                    )
                  }
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-cocoa/70">No items yet.</p>
        )}
      </section>

      <section className={card} aria-labelledby="entry-customer">
        <h2 id="entry-customer" className="font-medium">
          Customer
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ch" label="Order came by">
            <Select
              id="ch"
              value={channel}
              onChange={(e) => setChannel(e.target.value as OrderChannel)}
            >
              {ORDER_CHANNELS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="en" label={t.checkout.name} error={err("customerName")}>
            <Input id="en" {...register("customerName")} />
          </Field>
          <Field id="ep" label={t.checkout.phone} error={err("customerPhone")}>
            <Input id="ep" inputMode="tel" {...register("customerPhone")} />
          </Field>
          <Field id="ee" label={t.checkout.email} error={err("customerEmail")}>
            <Input id="ee" type="email" {...register("customerEmail")} />
          </Field>
        </div>
      </section>

      <section className={card} aria-labelledby="entry-address">
        <h2 id="entry-address" className="font-medium">
          Delivery
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            id="ediv"
            label={t.checkout.division}
            error={err("divisionId")}
          >
            <Select
              id="ediv"
              {...register("divisionId", {
                onChange: () => {
                  setValue("districtId", "");
                  setValue("thanaId", "");
                },
              })}
            >
              <option value="">{t.checkout.choose}</option>
              {divisions.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="edis"
            label={t.checkout.district}
            error={err("districtId")}
          >
            <Select
              id="edis"
              disabled={!divisionId}
              {...register("districtId", {
                onChange: () => setValue("thanaId", ""),
              })}
            >
              <option value="">{t.checkout.choose}</option>
              {districts.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="etha" label={t.checkout.thana} error={err("thanaId")}>
            <Select id="etha" disabled={!districtId} {...register("thanaId")}>
              <option value="">{t.checkout.choose}</option>
              {thanas.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field id="el1" label={t.checkout.line1} error={err("line1")}>
          <Input id="el1" {...register("line1")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="ear" label={t.checkout.area} error={err("area")}>
            <Input id="ear" {...register("area")} />
          </Field>
          <Field id="elm" label={t.checkout.landmark} error={err("landmark")}>
            <Input id="elm" {...register("landmark")} />
          </Field>
          <Field
            id="epc"
            label={t.checkout.postalCode}
            error={err("postalCode")}
          >
            <Input id="epc" inputMode="numeric" {...register("postalCode")} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="edd"
            label="Delivery day (for made-to-order items)"
            error={err("deliveryDate")}
          >
            <Input id="edd" type="date" {...register("deliveryDate")} />
          </Field>
          {quote ? null : (
            <Field id="ecc" label="Coupon code" error={err("couponCode")}>
              <Input id="ecc" {...register("couponCode")} />
            </Field>
          )}
        </div>
        <Field id="eno" label="Note from the customer" error={err("notes")}>
          <Textarea id="eno" rows={3} {...register("notes")} />
        </Field>
      </section>

      {problem ? (
        <p role="alert" className="text-sm text-burgundy">
          {problem}
        </p>
      ) : null}
      <Button type="submit" disabled={busy} loading={busy}>
        {"Place order"}
      </Button>
    </form>
  );
}

/** A quote's items, read-only: they are what the customer accepted. */
export function QuoteLines({ quote }: { quote: QuoteView }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-biscuit text-cocoa/70">
          <tr>
            <th className="py-1 font-medium">Item</th>
            <th className="text-end font-medium">Price</th>
            <th className="text-end font-medium">Qty</th>
            <th className="text-end font-medium">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-biscuit">
          {quote.lines.map((l) => (
            <tr key={l.variantId}>
              <td className="py-1.5">
                {l.productName}
                {l.variantName ? ` · ${l.variantName}` : ""}
              </td>
              <td className="text-end">{formatMoney(l.unitPrice)}</td>
              <td className="text-end">{l.quantity}</td>
              <td className="text-end">{formatMoney(l.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-biscuit">
          <tr>
            <td colSpan={3} className="py-1 text-end">
              Subtotal
            </td>
            <td className="text-end">{formatMoney(quote.subtotal)}</td>
          </tr>
          {quote.discountPercent ? (
            <tr>
              <td colSpan={3} className="py-1 text-end">
                Bulk discount ({quote.discountPercent}%)
              </td>
              <td className="text-end">−{formatMoney(quote.discountTotal)}</td>
            </tr>
          ) : null}
          <tr className="font-semibold">
            <td colSpan={3} className="py-1 text-end">
              Total before delivery
            </td>
            <td className="text-end">{formatMoney(quote.total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
