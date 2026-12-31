"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { WithStore } from "@/components/store-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  DAYS_BEFORE,
  EMPTY_OCCASION,
  MAX_OCCASIONS,
  OCCASION_LABEL_MAX,
  daysIn,
  monthName,
  occasionSchema,
  type OccasionInput,
  type OccasionValues,
} from "@/lib/occasion.schema";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useAddOccasionMutation,
  useOccasionsQuery,
  useRemoveOccasionMutation,
  type Occasion,
} from "@/lib/store/occasion-api";
import { t } from "@/lib/messages";

const o = t.occasions;
const errors = o.errors as Record<string, string>;
const say = (m?: string) => (m ? (errors[m] ?? m) : undefined);
const before = (n: number) =>
  n === 1 ? o.dayBeforeOption : o.daysBeforeOption.replace("{n}", `${n}`);

function Row({ item }: { item: Occasion }) {
  const [remove, state] = useRemoveOccasionMutation();
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p className="font-medium">{item.label}</p>
        <p className="text-sm text-cocoa/70">
          {o.when
            .replace("{date}", `${item.day} ${monthName(item.month)}`)
            .replace("{n}", `${item.daysBefore}`)}
        </p>
        {problem ? (
          <p role="alert" className="text-sm text-burgundy">
            {problem}
          </p>
        ) : null}
      </div>
      <Button
        type="button"
        variant="ghost"
        disabled={state.isLoading}
        aria-label={o.removeLabel.replace("{label}", item.label)}
        onClick={async () => {
          setProblem(null);
          try {
            await remove(item.id).unwrap();
          } catch (e) {
            setProblem(apiMessage(e, t.errors.generic));
          }
        }}
      >
        {o.remove}
      </Button>
    </li>
  );
}

function AddForm() {
  const [add, state] = useAddOccasionMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm<OccasionInput, unknown, OccasionValues>({
    resolver: zodResolver(occasionSchema),
    defaultValues: EMPTY_OCCASION,
  });
  const month = useWatch({ control: form.control, name: "month" });
  const e = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    setSaved(false);
    try {
      await add(values).unwrap();
      form.reset(EMPTY_OCCASION);
      setSaved(true);
    } catch (err) {
      setProblem(apiMessage(err, t.errors.generic));
    }
  });

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-4"
    >
      <Field
        id="occasion-label"
        label={o.label}
        hint={o.labelHint}
        error={say(e.label?.message)}
      >
        <Input
          id="occasion-label"
          maxLength={OCCASION_LABEL_MAX}
          aria-describedby={
            e.label ? "occasion-label-error" : "occasion-label-hint"
          }
          {...form.register("label")}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          id="occasion-month"
          label={o.month}
          error={say(e.month?.message)}
        >
          <Select
            id="occasion-month"
            {...form.register("month", { valueAsNumber: true })}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i + 1}>
                {monthName(i + 1)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="occasion-day" label={o.day} error={say(e.day?.message)}>
          <Select
            id="occasion-day"
            aria-describedby={e.day ? "occasion-day-error" : undefined}
            {...form.register("day", { valueAsNumber: true })}
          >
            {Array.from({ length: daysIn(Number(month)) }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="occasion-before" label={o.daysBefore}>
          <Select
            id="occasion-before"
            {...form.register("daysBefore", { valueAsNumber: true })}
          >
            {DAYS_BEFORE.map((n) => (
              <option key={n} value={n}>
                {before(n)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="space-y-1.5">
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            aria-describedby={e.consent ? "occasion-consent-error" : undefined}
            {...form.register("consent")}
          />
          <span>{o.consent}</span>
        </label>
        {e.consent ? (
          <p
            id="occasion-consent-error"
            role="alert"
            className="text-sm text-burgundy"
          >
            {say(e.consent.message)}
          </p>
        ) : null}
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-burgundy">
          {problem}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-sage">
          {o.saved}
        </p>
      ) : null}
      <Button type="submit" disabled={state.isLoading}>
        {state.isLoading ? o.adding : o.add}
      </Button>
    </form>
  );
}

function Reminders() {
  const { user, status } = useAppSelector((s) => s.auth);
  const list = useOccasionsQuery(undefined, { skip: !user });
  if (status === "loading" || list.isLoading)
    return <p role="status">{t.common.loading}</p>;
  if (!user)
    return (
      <Button asChild>
        <Link href={`/login?next=${encodeURIComponent("/account/occasions")}`}>
          {o.signIn}
        </Link>
      </Button>
    );
  if (list.isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(list.error, t.errors.generic)}
      </p>
    );
  const items = list.data ?? [];
  return (
    <div className="max-w-2xl space-y-6">
      <p className="text-sm text-cocoa/80">{o.hint}</p>
      {items.length ? (
        <ul className="divide-y divide-biscuit rounded-lg border border-biscuit bg-ivory px-4">
          {items.map((item) => (
            <Row key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-cocoa/70">{o.none}</p>
      )}
      {items.length >= MAX_OCCASIONS ? (
        <p className="text-sm">{o.full.replace("{max}", `${MAX_OCCASIONS}`)}</p>
      ) : (
        <AddForm />
      )}
    </div>
  );
}

/** The account page's reminder list and form (M-68, D-100). */
export function OccasionReminders() {
  return (
    <WithStore>
      <Reminders />
    </WithStore>
  );
}
