"use client";

import Link from "next/link";
import { useState } from "react";
import { Stars } from "@/components/catalogue/stars";
import { useLocale } from "@/components/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { localePath } from "@/lib/i18n";
import { moderationSchema } from "@/lib/reviews.schema";
import { apiMessage } from "@/lib/store/base-api";
import {
  useAdminReviewsQuery,
  useModerateReviewMutation,
  type AdminReview,
} from "@/lib/store/review-api";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  });

/**
 * Reviews waiting for a decision, and those already decided. Publishing or
 * taking one down is the only change staff can make: what the customer
 * wrote is never edited (the database refuses it).
 */
export function ReviewsDesk() {
  const [status, setStatus] = useState<string>("PENDING");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useAdminReviewsQuery({
    status,
    page,
  });
  const totalPages = data?.meta.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Reviews</h1>
        <Select
          aria-label="Status"
          className="w-48"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
          <option value="">All</option>
        </Select>
      </div>
      {isLoading ? <p role="status">Loading…</p> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load reviews")}
        </p>
      ) : null}
      {data && data.data.length === 0 ? (
        <p className="text-cocoa/70">No reviews here.</p>
      ) : null}
      {data && data.data.length > 0 ? (
        <ul className="space-y-3">
          {data.data.map((r) => (
            <ReviewCard key={r.id} review={r} />
          ))}
        </ul>
      ) : null}
      {totalPages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} of {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

function ReviewCard({ review: r }: { review: AdminReview }) {
  const { locale } = useLocale();
  const [moderate, state] = useModerateReviewMutation();
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const act = async (to: "APPROVED" | "REJECTED") => {
    const parsed = moderationSchema.safeParse({ status: to, note });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check the reason");
      return;
    }
    setProblem(null);
    try {
      await moderate({
        id: r.id,
        status: to,
        ...(parsed.data.note ? { note: parsed.data.note } : {}),
      }).unwrap();
      setNote("");
    } catch (e) {
      setProblem(apiMessage(e, "Could not save the decision"));
    }
  };

  return (
    <li className="space-y-2 rounded-lg border border-biscuit bg-ivory p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars value={r.rating} label={`${r.rating} stars`} />
        <Link
          className="font-medium underline"
          href={localePath(locale, `/product/${r.product.slug}`)}
        >
          {r.product.name}
        </Link>
        <span>{r.author}</span>
        {r.verified ? <Badge>Verified purchase</Badge> : null}
        <Badge>{label(r.status)}</Badge>
        <span className="text-cocoa/70">
          {when(r.createdAt)} · {r.locale}
        </span>
      </div>
      {r.title ? <p className="font-medium">{r.title}</p> : null}
      <p className="whitespace-pre-line">{r.body}</p>
      {r.decisionNote ? (
        <p className="text-cocoa/70">Reason given: {r.decisionNote}</p>
      ) : null}
      <div className="flex flex-wrap items-end gap-2">
        {r.status !== "APPROVED" ? (
          <Button
            size="sm"
            disabled={state.isLoading}
            onClick={() => void act("APPROVED")}
          >
            Publish
          </Button>
        ) : null}
        {r.status !== "REJECTED" ? (
          <>
            <Input
              aria-label="Reason for not publishing (the customer sees it)"
              placeholder="Reason for not publishing (the customer sees it)"
              className="w-80"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={state.isLoading}
              onClick={() => void act("REJECTED")}
            >
              {r.status === "APPROVED" ? "Take down" : "Do not publish"}
            </Button>
          </>
        ) : null}
      </div>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
    </li>
  );
}
