"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { WithStore } from "@/components/store-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  TOPICS,
  inquirySchema,
  toInquiryBody,
  type InquiryValues,
} from "@/lib/inquiry.schema";
import { apiMessage } from "@/lib/store/base-api";
import { useSendInquiryMutation } from "@/lib/store/engagement-api";
import { t } from "@/lib/messages";
import { useBotCheck } from "@/components/bot-check/use-bot-check";

function Form({ topic }: { topic?: (typeof TOPICS)[number] }) {
  const q = t.inquiry;
  const keys = { ...t.errors, ...q.errors } as Record<string, string>;
  const [send, state] = useSendInquiryMutation();
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const bot = useBotCheck();
  const form = useForm<InquiryValues>({
    resolver: zodResolver(inquirySchema),
    defaultValues: {
      topic: topic ?? "CUSTOM_CAKE",
      name: "",
      phone: "",
      email: "",
      company: "",
      message: "",
      eventDate: "",
      quantity: "",
      budget: "",
      website: "",
    },
  });
  const err = (k: keyof InquiryValues) => {
    const m = form.formState.errors[k]?.message;
    return m ? (keys[m] ?? m) : undefined;
  };
  const describedBy = (k: keyof InquiryValues) =>
    err(k) ? `${k}-error` : undefined;

  const submit = form.handleSubmit(async (values) => {
    if (bot.blocker) {
      setProblem(bot.blocker);
      return;
    }
    setProblem(null);
    try {
      const r = await send({
        ...toInquiryBody(values),
        botCheck: bot.token,
      }).unwrap();
      setDone(r.reference ? q.sent.replace("{ref}", r.reference) : q.sentNoRef);
      form.reset();
    } catch (e) {
      setProblem(apiMessage(e, t.errors.generic));
      bot.reset();
    }
  });

  if (done)
    return (
      <p role="status" className="rounded-lg border border-sage bg-ivory p-4">
        {done}
      </p>
    );

  const today = new Date().toISOString().slice(0, 10);
  return (
    <form onSubmit={submit} noValidate className="max-w-2xl space-y-5">
      <Field id="topic" label={q.topic} error={err("topic")}>
        <Select id="topic" {...form.register("topic")}>
          {TOPICS.map((k) => (
            <option key={k} value={k}>
              {q.topics[k]}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-5 md:grid-cols-2">
        <Field id="name" label={q.name} error={err("name")}>
          <Input
            id="name"
            autoComplete="name"
            aria-describedby={describedBy("name")}
            {...form.register("name")}
          />
        </Field>
        <Field id="phone" label={q.phone} error={err("phone")}>
          <Input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-describedby={describedBy("phone")}
            {...form.register("phone")}
          />
        </Field>
        <Field id="email" label={q.email} error={err("email")}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            aria-describedby={describedBy("email")}
            {...form.register("email")}
          />
        </Field>
        <Field id="company" label={q.company} error={err("company")}>
          <Input
            id="company"
            autoComplete="organization"
            {...form.register("company")}
          />
        </Field>
      </div>
      <Field
        id="message"
        label={q.message}
        hint={q.messageHint}
        error={err("message")}
      >
        <Textarea
          id="message"
          rows={5}
          maxLength={2000}
          aria-describedby={err("message") ? "message-error" : "message-hint"}
          {...form.register("message")}
        />
      </Field>
      <div className="grid gap-5 md:grid-cols-3">
        <Field id="eventDate" label={q.eventDate} error={err("eventDate")}>
          <Input
            id="eventDate"
            type="date"
            min={today}
            aria-describedby={describedBy("eventDate")}
            {...form.register("eventDate")}
          />
        </Field>
        <Field id="quantity" label={q.quantity} error={err("quantity")}>
          <Input
            id="quantity"
            inputMode="numeric"
            aria-describedby={describedBy("quantity")}
            {...form.register("quantity")}
          />
        </Field>
        <Field id="budget" label={q.budget} error={err("budget")}>
          <Input
            id="budget"
            inputMode="decimal"
            aria-describedby={describedBy("budget")}
            {...form.register("budget")}
          />
        </Field>
      </div>
      {/* Honeypot: off-screen and out of the tab order; people never fill it. */}
      <div
        aria-hidden
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label htmlFor="website">Website</label>
        <input
          id="website"
          tabIndex={-1}
          autoComplete="off"
          {...form.register("website")}
        />
      </div>
      {bot.element}
      {problem ? (
        <p role="alert" className="text-sm text-burgundy">
          {problem}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={state.isLoading}
        className="w-full sm:w-auto"
      >
        {q.submit}
      </Button>
    </form>
  );
}

/** Custom cakes, gifting and bulk orders: becomes a lead staff call back. */
export function InquiryForm(props: { topic?: (typeof TOPICS)[number] }) {
  return (
    <WithStore>
      <Form {...props} />
    </WithStore>
  );
}
