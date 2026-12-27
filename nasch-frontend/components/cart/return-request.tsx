"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/format";
import {
  CUSTOMER_REASONS,
  returnLines,
  returnRequestSchema,
  type ReturnRequestValues,
} from "@/lib/returns.schema";
import { apiMessage } from "@/lib/store/base-api";
import {
  useMyReturnsQuery,
  useRequestReturnMutation,
} from "@/lib/store/shop-api";
import type { OrderView } from "@/lib/cart/types";
import { t } from "@/lib/messages";

/**
 * A signed-in customer's returns for one order, and the form to ask for one
 * once it is delivered. Whether a return is allowed is the backend's call;
 * this form only explains the rules and shows its answer.
 */
export function ReturnRequest({ order }: { order: OrderView }) {
  const { data: returns } = useMyReturnsQuery(order.orderNumber);
  const [request, state] = useRequestReturnMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const r = t.returns;
  const reasons = r.reasons as Record<string, string>;
  const statuses = r.statuses as Record<string, string>;

  // What may still come back: bought minus what is in a return not declined.
  const left: Record<string, number> = {};
  for (const i of order.items) {
    const taken = (returns ?? [])
      .filter((x) => x.status !== "REJECTED")
      .flatMap((x) => x.items)
      .filter((x) => x.orderItemId === i.id)
      .reduce((n, x) => n + x.quantity, 0);
    left[i.id] = Math.max(0, i.quantity - taken);
  }

  const form = useForm<ReturnRequestValues>({
    resolver: zodResolver(returnRequestSchema),
    defaultValues: {
      reason: undefined,
      note: "",
      quantities: Object.fromEntries(order.items.map((i) => [i.id, 0])),
    },
  });

  const submit = form.handleSubmit(async (values) => {
    const items = returnLines(values, left);
    if (!items) {
      setProblem(r.chooseItems);
      return;
    }
    setProblem(null);
    try {
      await request({
        number: order.orderNumber,
        body: {
          reason: values.reason,
          ...(values.note ? { note: values.note } : {}),
          items,
        },
      }).unwrap();
      form.reset();
    } catch (e) {
      setProblem(apiMessage(e, t.errors.generic));
    }
  });

  const canAsk =
    order.status === "DELIVERED" && Object.values(left).some((n) => n > 0);

  return (
    <section className="space-y-4" aria-labelledby="returns-title">
      {returns && returns.length > 0 ? (
        <div className="space-y-2">
          <h2 id="returns-title" className="font-display text-xl font-semibold">
            {r.yours}
          </h2>
          <ul className="space-y-2 text-sm">
            {returns.map((x) => (
              <li
                key={x.id}
                className="rounded-lg border border-biscuit bg-ivory p-4"
              >
                <p>
                  <strong>{statuses[x.status] ?? x.status}</strong> ·{" "}
                  {reasons[x.reason] ?? x.reason}
                </p>
                <p className="text-cocoa/70">
                  {x.items
                    .map((i) => {
                      const line = order.items.find(
                        (l) => l.id === i.orderItemId,
                      );
                      return `${line?.productName ?? ""} × ${i.quantity}`;
                    })
                    .join(", ")}
                </p>
                {x.decisionNote ? (
                  <p className="text-cocoa/80">{x.decisionNote}</p>
                ) : null}
                {(x.refunds ?? []).map((f) => (
                  <p key={f.id}>
                    {r.refunded}: {formatMoney(f.amount)}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {canAsk ? (
        <form
          className="space-y-4 rounded-lg border border-biscuit p-5"
          onSubmit={(e) => void submit(e)}
          noValidate
        >
          <h2 className="font-display text-xl font-semibold">{r.title}</h2>
          <p className="text-sm text-cocoa/80">{r.hint}</p>
          <Field
            id="return-reason"
            label={r.reason}
            error={form.formState.errors.reason ? t.errors.required : undefined}
          >
            <Select id="return-reason" {...form.register("reason")}>
              <option value="">—</option>
              {CUSTOMER_REASONS.map((k) => (
                <option key={k} value={k}>
                  {reasons[k]}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{r.quantity}</legend>
            {order.items.map((i) =>
              left[i.id] > 0 ? (
                <label
                  key={i.id}
                  className="flex items-center justify-between gap-4 text-sm"
                >
                  <span>
                    {i.productName}
                    {i.variantName ? ` · ${i.variantName}` : ""}
                  </span>
                  <Select
                    className="w-24"
                    {...form.register(`quantities.${i.id}`, {
                      valueAsNumber: true,
                    })}
                  >
                    {Array.from({ length: left[i.id] + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </Select>
                </label>
              ) : null,
            )}
          </fieldset>
          <Field id="return-note" label={r.note}>
            <Textarea id="return-note" rows={3} {...form.register("note")} />
          </Field>
          {problem ? (
            <p role="alert" className="text-sm text-burgundy">
              {problem}
            </p>
          ) : null}
          <Button type="submit" disabled={state.isLoading}>
            {r.submit}
          </Button>
        </form>
      ) : null}
      {/* Outside the form: once the order shows "return requested" the form
          goes away, and the confirmation must not go with it. */}
      {state.isSuccess ? (
        <p role="status" className="animate-pop-in text-sm">
          {r.requested}
        </p>
      ) : null}
    </section>
  );
}
