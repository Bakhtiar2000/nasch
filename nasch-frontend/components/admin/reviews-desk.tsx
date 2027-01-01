"use client";

import Link from "next/link";
import { useState } from "react";
import { Stars } from "@/components/catalogue/stars";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { moderationSchema } from "@/lib/reviews.schema";
import { apiMessage } from "@/lib/store/base-api";
import {
  useAdminReviewsQuery,
  useBulkModerateReviewsMutation,
  useModerateReviewMutation,
  type AdminReview,
} from "@/lib/store/review-api";
import { Loading } from "@/components/ui/loading";
import {
  bulkNotice,
  count,
  stillPicked,
  toggleAll,
  toggleId,
} from "@/lib/admin/bulk";
import { pageOf } from "@/lib/admin/order-filters";
import { toast } from "@/lib/toast";
import { useUrlState } from "@/lib/use-url-state";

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
const URL_DEFAULTS = { status: "PENDING", page: "1" };

export function ReviewsDesk() {
  // Status and page in the address (D-109): the console home links here.
  const [url, setUrl] = useUrlState(URL_DEFAULTS);
  const status = url.status;
  const page = pageOf(url.page);
  const setPage = (n: number) => setUrl({ page: String(n) });
  const { data, isLoading, isError, error } = useAdminReviewsQuery({
    status,
    page,
  });
  const totalPages = data?.meta.totalPages ?? 1;
  const rows = data?.data ?? [];
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [bulk, bulkState] = useBulkModerateReviewsMutation();
  const applyBulk = async (to: "APPROVED" | "REJECTED") => {
    const parsed = moderationSchema.safeParse({ status: to, note });
    if (!parsed.success) {
      toast(parsed.error.issues[0]?.message ?? "Check the reason", "error");
      return;
    }
    try {
      const r = await bulk({
        ids: picked,
        status: to,
        ...(parsed.data.note ? { note: parsed.data.note } : {}),
      }).unwrap();
      bulkNotice(r);
      setPicked(stillPicked(r));
      setNote("");
    } catch {
      // The notice says why (D-110).
    }
  };
  const pageIds = rows.map((r) => r.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Reviews</h1>
        <Select
          aria-label="Status"
          className="w-48"
          value={status}
          onChange={(e) => {
            setUrl({ status: e.target.value, page: "1" });
            setPicked([]);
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
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load reviews")}
        </p>
      ) : null}
      {data && data.data.length === 0 ? (
        <p className="text-cocoa/70">No reviews here.</p>
      ) : null}
      {rows.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-biscuit bg-ivory p-3 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4"
              checked={pageIds.every((id) => picked.includes(id))}
              onChange={() => setPicked(toggleAll(picked, pageIds))}
            />
            {picked.length
              ? `${count(picked.length, "review")} selected`
              : "Select all on this page"}
          </label>
          {picked.length ? (
            <>
              <Button
                size="sm"
                disabled={bulkState.isLoading}
                onClick={() => void applyBulk("APPROVED")}
              >
                Publish
              </Button>
              <Input
                aria-label="Reason for not publishing the selected reviews (each customer sees it)"
                placeholder="Reason for not publishing (customers see it)"
                className="w-72"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={bulkState.isLoading}
                onClick={() => void applyBulk("REJECTED")}
              >
                Do not publish
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
      {rows.length > 0 ? (
        <ul className="space-y-3">
          {rows.map((r) => (
            <ReviewCard
              key={r.id}
              review={r}
              picked={picked.includes(r.id)}
              onPick={() => setPicked(toggleId(picked, r.id))}
            />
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

function ReviewCard({
  review: r,
  picked,
  onPick,
}: {
  review: AdminReview;
  picked: boolean;
  onPick: () => void;
}) {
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
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <li className="space-y-2 rounded-lg border border-biscuit bg-ivory p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <input
          type="checkbox"
          className="size-4"
          aria-label={`Select the review by ${r.author} on ${r.product.name}`}
          checked={picked}
          onChange={onPick}
        />
        <Stars value={r.rating} label={`${r.rating} stars`} />
        <Link
          className="font-medium underline"
          href={`/product/${r.product.slug}`}
        >
          {r.product.name}
        </Link>
        <span>{r.author}</span>
        {r.verified ? <Badge>Verified purchase</Badge> : null}
        <Badge>{label(r.status)}</Badge>
        <span className="text-cocoa/70">{when(r.createdAt)}</span>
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
