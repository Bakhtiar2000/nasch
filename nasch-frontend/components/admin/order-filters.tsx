"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  cleanFilter,
  isEmptyFilter,
  moreCount,
  moreFiltersSchema,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  sameFilter,
  type MoreFilters as MoreValues,
  type OrderFilter,
} from "@/lib/admin/order-filters";
import { methodLabel } from "@/lib/payment-labels";
import { apiMessage } from "@/lib/store/base-api";
import {
  useAdminDistrictsQuery,
  useDeleteOrderQueueMutation,
  useOrderQueuesQuery,
  useSaveOrderQueueMutation,
  type AdminDistrict,
} from "@/lib/store/ops-api";

const label = (s: string) =>
  s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

/**
 * The team's saved queues (D-59): one click applies a queue's filters; the
 * count is how many orders it holds right now.
 */
export function QueueBar({
  applied,
  onPick,
  mayManage,
}: {
  applied: OrderFilter;
  onPick: (f: OrderFilter) => void;
  mayManage: boolean;
}) {
  const q = useOrderQueuesQuery();
  const [remove] = useDeleteOrderQueueMutation();
  const [save, saving] = useSaveOrderQueueMutation();
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const current = q.data?.find((x) => sameFilter(x.filters, applied));

  return (
    <section aria-labelledby="queues" className="space-y-2">
      <h2 id="queues" className="text-sm font-medium text-cocoa/70">
        Saved queues
      </h2>
      {q.isError ? (
        <p role="alert" className="text-sm text-burgundy">
          {apiMessage(q.error, "Could not load the queues")}
        </p>
      ) : null}
      {q.data && q.data.length === 0 ? (
        <p className="text-sm text-cocoa/70">
          None yet. Filter the list, then save the filters as a queue for the
          team.
        </p>
      ) : null}
      {q.data?.length ? (
        <ul className="flex flex-wrap gap-2">
          {q.data.map((x) => (
            <li key={x.id} className="flex items-center">
              <Button
                type="button"
                size="sm"
                variant={x.id === current?.id ? "primary" : "outline"}
                aria-pressed={x.id === current?.id}
                disabled={x.count === null}
                title={x.problem ?? undefined}
                onClick={() => onPick(x.filters)}
              >
                {x.name}
                <span className="ms-2 tabular-nums">
                  {x.count === null ? "—" : x.count}
                </span>
              </Button>
              {mayManage ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete queue ${x.name}`}
                  onClick={async () => {
                    setMsg(null);
                    try {
                      await remove(x.id).unwrap();
                    } catch (e) {
                      setMsg({
                        ok: false,
                        text: apiMessage(e, "Could not delete"),
                      });
                    }
                  }}
                >
                  ×
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {mayManage && !isEmptyFilter(applied) && !current ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setMsg(null);
            if (name.trim().length < 2)
              return setMsg({ ok: false, text: "Name the queue" });
            try {
              await save({
                name: name.trim(),
                filters: cleanFilter(applied),
              }).unwrap();
              setName("");
              setMsg({ ok: true, text: "Queue saved" });
            } catch (err) {
              setMsg({
                ok: false,
                text: apiMessage(err, "Could not save the queue"),
              });
            }
          }}
        >
          <Input
            aria-label="Queue name"
            placeholder="Name these filters, e.g. COD to confirm"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="max-w-xs"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={saving.isLoading}
          >
            Save as a queue
          </Button>
        </form>
      ) : null}
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={msg.ok ? "text-sm" : "text-sm text-burgundy"}
        >
          {msg.text}
        </p>
      ) : null}
    </section>
  );
}

/** Districts under their division, in the order the API gives them. */
function byDivision(list: AdminDistrict[]) {
  const groups = new Map<string, AdminDistrict[]>();
  for (const d of list)
    groups.set(d.division, [...(groups.get(d.division) ?? []), d]);
  return [...groups];
}

const toForm = (f: OrderFilter): MoreValues => ({
  paymentStatus: f.paymentStatus ?? "",
  paymentMethod: f.paymentMethod ?? "",
  districtId: f.districtId ?? "",
  from: f.from ?? "",
  to: f.to ?? "",
  minTotal: f.minTotal ?? "",
  maxTotal: f.maxTotal ?? "",
});

/** Payment, place, day and value (PRD R5); applied together. */
export function MoreFilters({
  applied,
  onApply,
}: {
  applied: OrderFilter;
  onApply: (more: MoreValues) => void;
}) {
  const districts = useAdminDistrictsQuery();
  const n = moreCount(applied);
  return (
    <details className="rounded-lg border border-biscuit p-3" open={n > 0}>
      <summary className="cursor-pointer text-sm font-medium">
        More filters{n ? ` (${n})` : ""}
      </summary>
      {districts.isLoading ? (
        <p className="mt-3 text-sm">Loading…</p>
      ) : (
        // Rendered once the districts are in, so a saved district shows.
        <MoreForm
          applied={applied}
          onApply={onApply}
          districts={districts.data ?? []}
          count={n}
        />
      )}
    </details>
  );
}

function MoreForm({
  applied,
  onApply,
  districts,
  count: n,
}: {
  applied: OrderFilter;
  onApply: (more: MoreValues) => void;
  districts: AdminDistrict[];
  count: number;
}) {
  const form = useForm<MoreValues>({
    resolver: zodResolver(moreFiltersSchema),
    defaultValues: toForm(applied),
  });
  const err = form.formState.errors;
  return (
    <form
      noValidate
      className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={form.handleSubmit(onApply)}
    >
      <Field id="f-pay-status" label="Payment">
        <Select id="f-pay-status" {...form.register("paymentStatus")}>
          <option value="">Any payment</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="f-pay-method" label="Method">
        <Select id="f-pay-method" {...form.register("paymentMethod")}>
          <option value="">Any method</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {methodLabel(m)}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="f-district" label="Delivery district">
        <Select id="f-district" {...form.register("districtId")}>
          <option value="">Anywhere</option>
          {byDivision(districts).map(([division, list]) => (
            <optgroup key={division} label={division}>
              {list.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.isActive ? "" : " (switched off)"}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      <div />
      <Field id="f-from" label="Placed from (Dhaka day)">
        <Input id="f-from" type="date" {...form.register("from")} />
      </Field>
      <Field id="f-to" label="Placed until" error={err.to?.message}>
        <Input id="f-to" type="date" {...form.register("to")} />
      </Field>
      <Field id="f-min" label="Total from (৳)" error={err.minTotal?.message}>
        <Input id="f-min" inputMode="decimal" {...form.register("minTotal")} />
      </Field>
      <Field id="f-max" label="Total up to (৳)" error={err.maxTotal?.message}>
        <Input id="f-max" inputMode="decimal" {...form.register("maxTotal")} />
      </Field>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
        {n ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              const none = toForm({});
              form.reset(none);
              onApply(none);
            }}
          >
            Clear these filters
          </Button>
        ) : null}
      </div>
    </form>
  );
}
