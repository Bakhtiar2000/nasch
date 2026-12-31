"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  QUESTION_MAX,
  askSchema,
  type AskValues,
} from "@/lib/questions.schema";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useAskQuestionMutation,
  useMyQuestionsQuery,
} from "@/lib/store/question-api";
import { t } from "@/lib/messages";

/**
 * Asking about a product (D-90): a sign-in link, or the form, with the
 * visitor's own questions that are still waiting. Answers appear on the page
 * once staff reply; the customer is told by SMS or email.
 */
export function QuestionForm({ slug }: { slug: string }) {
  const q = t.questions;
  const errors = q.errors as Record<string, string>;
  const { user, status } = useAppSelector((s) => s.auth);
  const mine = useMyQuestionsQuery(slug, { skip: !user });
  const [ask, state] = useAskQuestionMutation();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<AskValues>({
    resolver: zodResolver(askSchema),
    defaultValues: { question: "" },
  });
  const message = form.formState.errors.question?.message;
  const error = message ? (errors[message] ?? message) : undefined;

  if (status === "loading") return null;
  if (!user)
    return (
      <p className="text-sm">
        <Link
          className="text-burgundy underline"
          href={`/login?next=${encodeURIComponent(`/product/${slug}#questions`)}`}
        >
          {q.signInToAsk}
        </Link>
      </p>
    );

  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      await ask({ slug, question: values.question }).unwrap();
      form.reset();
      setOpen(false);
      setSent(true);
    } catch (e) {
      setProblem(apiMessage(e, t.errors.generic));
    }
  });

  return (
    <div className="space-y-4">
      {mine.data && mine.data.length > 0 ? (
        <div className="space-y-2 rounded-lg border border-biscuit bg-ivory p-4 text-sm">
          <p className="font-medium">{q.waiting}</p>
          <ul className="list-disc space-y-1 pl-5 text-cocoa/80">
            {mine.data.map((m) => (
              <li key={m.id}>{m.question}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {sent ? (
        <p role="status" className="text-sm text-sage">
          {q.sent}
        </p>
      ) : null}
      {open ? (
        <form onSubmit={submit} noValidate className="space-y-3">
          <Field id="question-text" label={q.label} hint={q.hint} error={error}>
            <Textarea
              id="question-text"
              rows={4}
              maxLength={QUESTION_MAX}
              aria-describedby={
                error ? "question-text-error" : "question-text-hint"
              }
              {...form.register("question")}
            />
          </Field>
          {problem ? (
            <p role="alert" className="text-sm text-burgundy">
              {problem}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={state.isLoading}>
              {q.submit}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              {q.cancel}
            </Button>
          </div>
        </form>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            setSent(false);
            setOpen(true);
          }}
        >
          {q.ask}
        </Button>
      )}
    </div>
  );
}
