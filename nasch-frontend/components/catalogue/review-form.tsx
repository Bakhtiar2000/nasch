"use client";

import Link from "next/link";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ReviewItem } from "@/components/catalogue/review-item";
import { Stars } from "@/components/catalogue/stars";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatNumber } from "@/lib/format";
import { localePath } from "@/lib/i18n";
import {
  reviewPayload,
  reviewSchema,
  type ReviewValues,
} from "@/lib/reviews.schema";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useMyReviewQuery,
  useProductReviewsQuery,
  useWriteReviewMutation,
} from "@/lib/store/review-api";

/**
 * The visitor's own review of this product: a sign-in link, their review and
 * its moderation state, or the form. Whether a review counts as a verified
 * purchase is the backend's call.
 */
export function ReviewForm({ slug }: { slug: string }) {
  const { t, locale } = useLocale();
  const r = t.reviews;
  const errors = r.errors as Record<string, string>;
  const statuses = r.statuses as Record<string, string>;
  const { user, status } = useAppSelector((s) => s.auth);
  const mine = useMyReviewQuery(slug, { skip: !user });
  const [write, state] = useWriteReviewMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const form = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: 0, title: "", body: "" },
  });
  const err = (k: keyof ReviewValues) => {
    const m = form.formState.errors[k]?.message;
    return m ? (errors[m] ?? m) : undefined;
  };

  if (status === "loading") return null;
  if (!user)
    return (
      <p className="text-sm">
        <Link
          className="text-burgundy underline"
          href={`${localePath(locale, "/login")}?next=${encodeURIComponent(localePath(locale, `/product/${slug}`))}`}
        >
          {r.signInToWrite}
        </Link>
      </p>
    );
  if (mine.isLoading) return null;
  if (mine.data)
    return (
      <div className="space-y-1 rounded-lg border border-biscuit bg-ivory p-4 text-sm">
        <p className="font-medium">
          {r.yours}: {statuses[mine.data.status] ?? mine.data.status}
        </p>
        <Stars
          value={mine.data.rating}
          label={r.stars.replace("{n}", formatNumber(mine.data.rating, locale))}
        />
        {mine.data.status === "PENDING" ? (
          <p className="text-cocoa/80">{r.sent}</p>
        ) : null}
        {mine.data.decisionNote ? (
          <p className="text-cocoa/80">{mine.data.decisionNote}</p>
        ) : null}
      </div>
    );
  if (!open)
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        {r.write}
      </Button>
    );

  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      await write({ slug, body: reviewPayload(values) }).unwrap();
    } catch (e) {
      setProblem(apiMessage(e, t.errors.generic));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Controller
        control={form.control}
        name="rating"
        render={({ field }) => (
          <fieldset
            aria-describedby={err("rating") ? "rating-error" : undefined}
          >
            <legend className="mb-1 text-sm font-medium">{r.rating}</legend>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="cursor-pointer text-2xl">
                  <input
                    type="radio"
                    name={field.name}
                    value={n}
                    checked={field.value === n}
                    onChange={() => field.onChange(n)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden
                    className={`rounded peer-focus-visible:outline-2 peer-focus-visible:outline-burgundy ${
                      field.value >= n ? "text-caramel" : "text-biscuit"
                    }`}
                  >
                    ★
                  </span>
                  <span className="sr-only">
                    {r.stars.replace("{n}", formatNumber(n, locale))}
                  </span>
                </label>
              ))}
            </div>
            {err("rating") ? (
              <p
                id="rating-error"
                role="alert"
                className="text-sm text-burgundy"
              >
                {err("rating")}
              </p>
            ) : null}
          </fieldset>
        )}
      />
      <Field id="review-title" label={r.reviewTitle} error={err("title")}>
        <Input id="review-title" maxLength={120} {...form.register("title")} />
      </Field>
      <Field
        id="review-body"
        label={r.body}
        hint={r.bodyHint}
        error={err("body")}
      >
        <Textarea
          id="review-body"
          rows={5}
          maxLength={2000}
          aria-describedby={
            err("body") ? "review-body-error" : "review-body-hint"
          }
          {...form.register("body")}
        />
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
  );
}

/** Pages after the first, fetched on demand; the first page came from the server. */
export function MoreReviews({
  slug,
  totalPages,
}: {
  slug: string;
  totalPages: number;
}) {
  const { t } = useLocale();
  const [pages, setPages] = useState<number[]>([]);
  const next = (pages.at(-1) ?? 1) + 1;
  return (
    <>
      {pages.map((page) => (
        <ReviewPage key={page} slug={slug} page={page} />
      ))}
      {next <= totalPages ? (
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => setPages((p) => [...p, next])}
        >
          {t.reviews.more}
        </Button>
      ) : null}
    </>
  );
}

function ReviewPage({ slug, page }: { slug: string; page: number }) {
  const { t, locale } = useLocale();
  const { data, isLoading, isError } = useProductReviewsQuery({ slug, page });
  if (isLoading) return <p role="status">{t.common.loading}</p>;
  if (isError || !data) return <p role="alert">{t.errors.generic}</p>;
  return (
    <ul className="divide-y divide-biscuit/60 border-t border-biscuit/60">
      {data.reviews.map((x) => (
        <ReviewItem key={x.id} review={x} locale={locale} />
      ))}
    </ul>
  );
}
