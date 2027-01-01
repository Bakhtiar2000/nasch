"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ItemPicker } from "@/components/admin/order-entry";
import {
  DEFAULT_VALID_DAYS,
  QUOTE_NOTE_MAX,
  quoteBody,
  quoteProblem,
} from "@/lib/admin/quotes";
import { addLine, linesProblem, type StaffLine } from "@/lib/admin/staff-order";
import { formatMoney } from "@/lib/format";
import {
  useCreateQuoteMutation,
  useLeadQuotesQuery,
  useWithdrawQuoteMutation,
} from "@/lib/store/quote-api";
import { Loading } from "@/components/ui/loading";
import { apiMessage } from "@/lib/store/base-api";

const STATUS: Record<string, string> = {
  OPEN: "Open",
  ORDERED: "Ordered",
  WITHDRAWN: "Withdrawn",
};

/** A lead's quotes (M-71, D-103): list, make one, withdraw, open to print or order. */
export function LeadQuotes({
  leadId,
  open,
}: {
  leadId: string;
  open: boolean;
}) {
  const {
    data: quotes,
    isLoading,
    isError,
    error,
  } = useLeadQuotesQuery(leadId);
  const [withdraw, withdrawing] = useWithdrawQuoteMutation();
  const [making, setMaking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <section
      className="space-y-3 border-t border-biscuit pt-4"
      aria-labelledby={`quotes-${leadId}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id={`quotes-${leadId}`} className="font-medium">
          Quotes
        </h3>
        {open && !making ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setMaking(true)}
          >
            New quote
          </Button>
        ) : null}
      </div>
      {isLoading ? (
        <Loading rows={2} />
      ) : isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load the quotes")}
        </p>
      ) : quotes?.length ? (
        <ul className="divide-y divide-biscuit rounded border border-biscuit bg-white">
          {quotes.map((q) => (
            <li
              key={q.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2"
            >
              <Link
                className="font-medium underline"
                href={`/admin/quotes/${q.id}`}
              >
                {q.ref}
              </Link>
              <span>{formatMoney(q.total)}</span>
              <span className="text-cocoa/70">
                {STATUS[q.status]}
                {q.status === "OPEN" ? ` · valid until ${q.validUntil}` : ""}
                {q.order ? ` · ${q.order.orderNumber}` : ""}
              </span>
              {q.status === "OPEN" ? (
                <span className="ms-auto flex gap-2">
                  <Button asChild size="sm">
                    <Link href={`/admin/quotes/${q.id}/order`}>Order it</Link>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={withdrawing.isLoading}
                    onClick={async () => {
                      setProblem(null);
                      try {
                        await withdraw(q.id).unwrap();
                      } catch {
                        // The notice says why (D-110).
                      }
                    }}
                  >
                    Withdraw
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : !making ? (
        <p className="text-cocoa/70">No quotes yet.</p>
      ) : null}
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      {making ? (
        <NewQuote leadId={leadId} onDone={() => setMaking(false)} />
      ) : null}
    </section>
  );
}

function NewQuote({ leadId, onDone }: { leadId: string; onDone: () => void }) {
  const [lines, setLines] = useState<StaffLine[]>([]);
  const [discount, setDiscount] = useState("0");
  const [days, setDays] = useState(String(DEFAULT_VALID_DAYS));
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [create, state] = useCreateQuoteMutation();

  const submit = async () => {
    const percent = Number(discount);
    const validDays = Number(days);
    const bad = linesProblem(lines) ?? quoteProblem(percent, validDays);
    if (bad) {
      setProblem(bad);
      return;
    }
    setProblem(null);
    try {
      await create({
        leadId,
        body: quoteBody(lines, percent, validDays, note),
      }).unwrap();
      onDone();
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <div className="space-y-3 rounded border border-biscuit bg-ivory p-3">
      <p className="text-cocoa/70">
        Prices come from the shop, campaigns included; the discount applies to
        the whole quote. Stocked items cannot be quoted above what is in stock.
      </p>
      <ItemPicker onPick={(l) => setLines((ls) => addLine(ls, l))} />
      {lines.length ? (
        <ul className="divide-y divide-biscuit">
          {lines.map((l) => (
            <li
              key={l.variantId}
              className="flex flex-wrap items-center gap-2 py-1.5"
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
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`qd-${leadId}`} label="Bulk discount (%)">
          <Input
            id={`qd-${leadId}`}
            inputMode="numeric"
            value={discount}
            onChange={(e) => setDiscount(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        <Field id={`qv-${leadId}`} label="Valid for (days)">
          <Input
            id={`qv-${leadId}`}
            inputMode="numeric"
            value={days}
            onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
      </div>
      <Field
        id={`qn-${leadId}`}
        label="Note on the quote (packaging, branding, delivery)"
      >
        <Textarea
          id={`qn-${leadId}`}
          rows={3}
          maxLength={QUOTE_NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={state.isLoading}
          onClick={() => void submit()}
          loading={state.isLoading}
        >
          {"Make quote"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
