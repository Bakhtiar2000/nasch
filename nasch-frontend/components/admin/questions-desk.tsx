"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  ANSWER_MAX,
  QUESTION_MAX,
  answerSchema,
  faqSchema,
} from "@/lib/questions.schema";
import { apiMessage } from "@/lib/store/base-api";
import {
  useAddFaqMutation,
  useAdminQuestionsQuery,
  useAnswerQuestionMutation,
  useBulkHideQuestionsMutation,
  useHideQuestionMutation,
  type AdminQuestion,
} from "@/lib/store/question-api";
import { Loading } from "@/components/ui/loading";
import {
  bulkNotice,
  count,
  stillPicked,
  toggleAll,
  toggleId,
} from "@/lib/admin/bulk";
import { pageOf } from "@/lib/admin/order-filters";
import { useUrlState } from "@/lib/use-url-state";

const STATUSES = ["PENDING", "ANSWERED", "HIDDEN"] as const;
const STATUS_LABEL: Record<string, string> = {
  PENDING: "Waiting",
  ANSWERED: "Answered",
  HIDDEN: "Hidden",
};
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  });

/** Switches between the two kinds of customer content (both `reviews.moderate`). */
export function CustomerContentTabs({
  current,
}: {
  current: "reviews" | "questions";
}) {
  const tab = (key: "reviews" | "questions", label: string) => (
    <Link
      href={`/admin/${key}`}
      aria-current={current === key ? "page" : undefined}
      className={`rounded-full px-4 py-1.5 text-sm ${
        current === key
          ? "bg-cocoa text-cream"
          : "border border-biscuit text-cocoa hover:bg-biscuit/30"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Customer content" className="flex gap-2">
      {tab("reviews", "Reviews")}
      {tab("questions", "Product questions")}
    </nav>
  );
}

function Pager({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
      <Button
        size="sm"
        variant="outline"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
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
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}

/**
 * Customers' questions about products (M-57, D-90). Answering publishes the
 * question and answer on the product page and tells the customer (the first
 * time only); hiding keeps it off the page. What the customer wrote is never
 * edited.
 */
const URL_DEFAULTS = { status: "PENDING", page: "1" };

export function QuestionsDesk() {
  // Status and page in the address (D-109): the console home links here.
  const [url, setUrl] = useUrlState(URL_DEFAULTS);
  const status = url.status;
  const page = pageOf(url.page);
  const setPage = (n: number) => setUrl({ page: String(n) });
  const { data, isLoading, isError, error } = useAdminQuestionsQuery({
    status,
    page,
  });
  const rows = data?.data ?? [];
  const [picked, setPicked] = useState<string[]>([]);
  const [bulkHide, bulkState] = useBulkHideQuestionsMutation();
  const pageIds = rows.map((q) => q.id);
  const hidePicked = async () => {
    try {
      const r = await bulkHide(picked).unwrap();
      bulkNotice(r);
      setPicked(stillPicked(r));
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <div className="space-y-6">
      <CustomerContentTabs current="questions" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">
          Product questions
        </h1>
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
              {STATUS_LABEL[s]}
            </option>
          ))}
          <option value="">All</option>
        </Select>
      </div>
      <p className="max-w-2xl text-sm text-cocoa/70">
        To add the shop&apos;s own answers (allergens, storage, gifting), open
        the product and use its Questions and answers panel.
      </p>
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load questions")}
        </p>
      ) : null}
      {data && data.data.length === 0 ? (
        <p className="text-cocoa/70">No questions here.</p>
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
              ? `${count(picked.length, "question")} selected`
              : "Select all on this page"}
          </label>
          {picked.length ? (
            <Button
              size="sm"
              variant="outline"
              disabled={bulkState.isLoading}
              onClick={() => void hidePicked()}
            >
              Hide selected
            </Button>
          ) : null}
        </div>
      ) : null}
      {rows.length > 0 ? (
        <ul className="space-y-3">
          {rows.map((q) => (
            <QuestionCard
              key={q.id}
              question={q}
              showProduct
              picked={picked.includes(q.id)}
              onPick={() => setPicked(toggleId(picked, q.id))}
            />
          ))}
        </ul>
      ) : null}
      <Pager
        page={page}
        totalPages={data?.meta.totalPages ?? 1}
        onPage={setPage}
      />
    </div>
  );
}

function QuestionCard({
  question: q,
  showProduct = false,
  picked,
  onPick,
}: {
  question: AdminQuestion;
  showProduct?: boolean;
  /** With `onPick`, the card can be chosen for a bulk action. */
  picked?: boolean;
  onPick?: () => void;
}) {
  const [answer, answerState] = useAnswerQuestionMutation();
  const [hide, hideState] = useHideQuestionMutation();
  const [text, setText] = useState(q.answer ?? "");
  const [editing, setEditing] = useState(q.status !== "ANSWERED");
  const [problem, setProblem] = useState<string | null>(null);
  const busy = answerState.isLoading || hideState.isLoading;
  const fieldId = `answer-${q.id}`;

  const save = async () => {
    const parsed = answerSchema.safeParse(text);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check the answer");
      return;
    }
    setProblem(null);
    try {
      await answer({ id: q.id, answer: parsed.data }).unwrap();
      setEditing(false);
    } catch {
      // The notice says why (D-110).
    }
  };
  const hideIt = async () => {
    setProblem(null);
    try {
      await hide(q.id).unwrap();
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <li className="space-y-2 rounded-lg border border-biscuit bg-ivory p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {onPick ? (
          <input
            type="checkbox"
            className="size-4"
            aria-label={`Select the question: ${q.question.slice(0, 60)}`}
            checked={!!picked}
            onChange={onPick}
          />
        ) : null}
        {showProduct ? (
          <Link
            className="font-medium underline"
            href={`/admin/products/${q.product.id}`}
          >
            {q.product.name}
          </Link>
        ) : null}
        <span>{q.askedBy ?? "Written by the shop"}</span>
        <Badge>{STATUS_LABEL[q.status] ?? q.status}</Badge>
        <span className="text-cocoa/70">{when(q.createdAt)}</span>
      </div>
      <p className="whitespace-pre-line font-medium">{q.question}</p>
      {editing ? (
        <Field
          id={fieldId}
          label={q.status === "ANSWERED" ? "Edit the answer" : "Answer"}
          hint={
            q.askedBy && !q.answeredAt
              ? "Shown on the product page; the customer is told by SMS or email."
              : "Shown on the product page."
          }
          error={problem ?? undefined}
        >
          <Textarea
            id={fieldId}
            rows={3}
            maxLength={ANSWER_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
      ) : (
        <p className="whitespace-pre-line text-cocoa/90">{q.answer}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {editing ? (
          <Button size="sm" disabled={busy} onClick={() => void save()}>
            {q.status === "ANSWERED" ? "Save answer" : "Answer and publish"}
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => setEditing(true)}
          >
            Edit answer
          </Button>
        )}
        {q.status !== "HIDDEN" ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void hideIt()}
          >
            {q.status === "ANSWERED" ? "Take off the page" : "Hide"}
          </Button>
        ) : null}
      </div>
      {problem && !editing ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
    </li>
  );
}

/**
 * The product editor's Questions and answers panel: the product's own FAQ
 * (written by staff, shown at once, first on the page) and customers'
 * questions about it.
 */
export function ProductQuestionsPanel({ productId }: { productId: string }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useAdminQuestionsQuery({
    status: "",
    page,
    productId,
  });
  const [add, addState] = useAddFaqMutation();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    const parsed = faqSchema.safeParse({ question, answer });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check the entry");
      return;
    }
    setProblem(null);
    try {
      await add({ productId, ...parsed.data }).unwrap();
      setQuestion("");
      setAnswer("");
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <section
      aria-labelledby="product-questions"
      className="space-y-4 rounded-lg border border-biscuit bg-ivory p-5"
    >
      <div className="space-y-1">
        <h2 id="product-questions" className="font-medium">
          Questions and answers
        </h2>
        <p className="text-sm text-cocoa/70">
          Answers people need before buying: allergens, storage, how long it
          keeps, gifting. The shop&apos;s own entries show first on the product
          page.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field id="faq-question" label="Question">
          <Input
            id="faq-question"
            maxLength={QUESTION_MAX}
            placeholder="How should I store it?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </Field>
        <Field id="faq-answer" label="Answer">
          <Textarea
            id="faq-answer"
            rows={2}
            maxLength={ANSWER_MAX}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
        </Field>
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-burgundy">
          {problem}
        </p>
      ) : null}
      <Button
        type="button"
        size="sm"
        disabled={addState.isLoading}
        onClick={() => void submit()}
      >
        Add to the product page
      </Button>
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load questions")}
        </p>
      ) : null}
      {data && data.data.length > 0 ? (
        <ul className="space-y-3">
          {data.data.map((q) => (
            <QuestionCard key={q.id} question={q} />
          ))}
        </ul>
      ) : null}
      <Pager
        page={page}
        totalPages={data?.meta.totalPages ?? 1}
        onPage={setPage}
      />
    </section>
  );
}
