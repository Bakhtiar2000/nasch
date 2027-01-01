"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/format";
import {
  TOPICS,
  inquirySchema,
  toInquiryBody,
  type InquiryValues,
} from "@/lib/inquiry.schema";
import { apiMessage } from "@/lib/store/base-api";
import {
  useCreateLeadMutation,
  useLeadActionMutation,
  useLeadAssigneesQuery,
  useLeadQuery,
  useLeadSummaryQuery,
  useLeadsQuery,
  type LeadDetail,
} from "@/lib/store/lead-api";
import { useAppSelector } from "@/lib/store/hooks";
import { t } from "@/lib/messages";
import { LeadQuotes } from "@/components/admin/lead-quotes";
import { Loading } from "@/components/ui/loading";
import { pageOf } from "@/lib/admin/order-filters";
import { useUrlState } from "@/lib/use-url-state";

const STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"];
const SOURCES = ["PHONE", "WALK_IN", "SOCIAL", "REFERRAL", "OTHER"];
const label = (s: string) =>
  s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  });
const local = (e164: string) => (e164.startsWith("+88") ? e164.slice(3) : e164);

const URL_DEFAULTS = { status: "open", mine: "", overdue: "", page: "1" };

export function LeadsDesk() {
  // Filters and page in the address (D-109): the console home links here.
  const [url, setUrl] = useUrlState(URL_DEFAULTS);
  const status = url.status;
  const mine = url.mine === "true";
  const overdue = url.overdue === "true";
  const page = pageOf(url.page);
  const setStatus = (v: string) => setUrl({ status: v });
  const setMine = (v: boolean) => setUrl({ mine: v ? "true" : "" });
  const setOverdue = (v: boolean) => setUrl({ overdue: v ? "true" : "" });
  const setPage = (n: number) => setUrl({ page: String(n) });
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const summary = useLeadSummaryQuery();
  const { data, isLoading, isError, error } = useLeadsQuery({
    page,
    mine,
    overdue,
    q: q.length >= 2 ? q : undefined,
    ...(status === "open"
      ? { scope: "open" as const }
      : status
        ? { status }
        : {}),
  });
  const reset = () => {
    setPage(1);
    setOpen(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Leads</h1>
        <Button type="button" onClick={() => setAdding(!adding)}>
          {adding ? "Close" : "New lead"}
        </Button>
      </div>
      {summary.data ? (
        <p className="flex flex-wrap gap-3 text-sm">
          <Badge>{summary.data.new} new</Badge>
          <Badge>{summary.data.overdue} follow-ups overdue</Badge>
          <Badge>{summary.data.mine} open and mine</Badge>
        </p>
      ) : null}
      {adding ? <NewLead onDone={() => setAdding(false)} /> : null}
      <div className="flex flex-wrap items-end gap-3">
        <Select
          aria-label="Status"
          className="w-44"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            reset();
          }}
        >
          <option value="open">Open</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
          <option value="">All</option>
        </Select>
        <Input
          aria-label="Search by reference, name, company or phone"
          placeholder="L-1042, name, company, phone"
          className="w-72"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            reset();
          }}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={mine}
            onChange={(e) => {
              setMine(e.target.checked);
              reset();
            }}
          />
          Mine
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => {
              setOverdue(e.target.checked);
              reset();
            }}
          />
          Overdue follow-up
        </label>
      </div>
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load leads")}
        </p>
      ) : null}
      {data && data.data.length === 0 ? (
        <p className="text-cocoa/70">No leads here.</p>
      ) : null}
      {data && data.data.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-biscuit text-cocoa/70">
              <tr>
                <th className="py-2">Lead</th>
                <th>Received</th>
                <th>Who</th>
                <th>About</th>
                <th>Status</th>
                <th>Owner</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.data.map((l) => (
                <Row
                  key={l.id}
                  lead={l}
                  open={open === l.id}
                  toggle={() => setOpen(open === l.id ? null : l.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {data && data.meta.totalPages > 1 ? (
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
            Page {page} of {data.meta.totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= data.meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

function Row({
  lead: l,
  open,
  toggle,
}: {
  lead: NonNullable<ReturnType<typeof useLeadsQuery>["data"]>["data"][number];
  open: boolean;
  toggle: () => void;
}) {
  return (
    <>
      <tr className="border-b border-biscuit/60">
        <td className="py-2 font-medium">{l.reference}</td>
        <td>{when(l.createdAt)}</td>
        <td>
          {l.name}
          {l.company ? ` · ${l.company}` : ""}
          <br />
          <span className="text-cocoa/70">{local(l.phone)}</span>
        </td>
        <td>
          {label(l.topic)}
          <br />
          <span className="text-cocoa/70">{label(l.source)}</span>
        </td>
        <td>
          <Badge>{label(l.status)}</Badge>
          {l.overdue ? (
            <span className="ms-2 text-burgundy">Follow-up overdue</span>
          ) : null}
        </td>
        <td>{l.assignedTo?.fullName ?? "—"}</td>
        <td className="text-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={open}
            onClick={toggle}
          >
            {open ? "Close" : "Open"}
          </Button>
        </td>
      </tr>
      {open ? (
        <tr>
          <td colSpan={7} className="bg-ivory p-4">
            <LeadPanel id={l.id} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

function LeadPanel({ id }: { id: string }) {
  const { data, isLoading, isError, error } = useLeadQuery(id);
  if (isLoading) return <Loading />;
  if (isError || !data)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, "Could not load the lead")}
      </p>
    );
  return <LeadDetailView lead={data} />;
}

function LeadDetailView({ lead }: { lead: LeadDetail }) {
  const me = useAppSelector((s) => s.auth.user);
  const assignees = useLeadAssigneesQuery();
  const [act, state] = useLeadActionMutation();
  const [to, setTo] = useState("");
  const [why, setWhy] = useState("");
  const [noteType, setNoteType] = useState<"CALL" | "NOTE">("CALL");
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [orderNumber, setOrderNumber] = useState("");

  const run = async (
    action: "status" | "assign" | "notes" | "convert",
    body: Record<string, unknown>,
    after?: () => void,
  ) => {
    try {
      await act({ id: lead.id, action, body }).unwrap();
      after?.();
    } catch {
      // The notice says why (D-110).
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-3 text-sm">
        <p>
          <a className="underline" href={`tel:${lead.phone}`}>
            {local(lead.phone)}
          </a>
          {lead.email ? (
            <>
              {" · "}
              <a className="underline" href={`mailto:${lead.email}`}>
                {lead.email}
              </a>
            </>
          ) : null}
        </p>
        <p className="whitespace-pre-line">{lead.message}</p>
        <dl className="grid grid-cols-3 gap-1">
          {lead.eventDate ? (
            <>
              <dt className="text-cocoa/70">Needed on</dt>
              <dd className="col-span-2">{lead.eventDate.slice(0, 10)}</dd>
            </>
          ) : null}
          {lead.quantity ? (
            <>
              <dt className="text-cocoa/70">Quantity</dt>
              <dd className="col-span-2">{lead.quantity}</dd>
            </>
          ) : null}
          {lead.budget ? (
            <>
              <dt className="text-cocoa/70">Budget</dt>
              <dd className="col-span-2">{formatMoney(lead.budget)}</dd>
            </>
          ) : null}
          {lead.nextFollowUpAt ? (
            <>
              <dt className="text-cocoa/70">Follow up</dt>
              <dd
                className={`col-span-2 ${lead.overdue ? "text-burgundy" : ""}`}
              >
                {when(lead.nextFollowUpAt)}
              </dd>
            </>
          ) : null}
          {lead.lostReason ? (
            <>
              <dt className="text-cocoa/70">Lost because</dt>
              <dd className="col-span-2">{lead.lostReason}</dd>
            </>
          ) : null}
          {lead.order ? (
            <>
              <dt className="text-cocoa/70">Became order</dt>
              <dd className="col-span-2">
                <Link
                  className="underline"
                  href={`/admin/orders/${lead.order.id}`}
                >
                  {lead.order.orderNumber}
                </Link>{" "}
                ({label(lead.order.status)})
              </dd>
            </>
          ) : null}
        </dl>
        <h3 className="pt-2 font-medium">History</h3>
        <ol className="space-y-1">
          {lead.activities.map((a) => (
            <li key={a.id}>
              <span className="text-cocoa/70">{when(a.createdAt)}</span> ·{" "}
              {label(a.type)}
              {a.fromStatus && a.toStatus
                ? ` (${label(a.fromStatus)} → ${label(a.toStatus)})`
                : ""}
              {a.actor ? ` · ${a.actor}` : ""}
              {a.note ? (
                <span className="block whitespace-pre-line ps-4 text-cocoa/80">
                  {a.type === "FOLLOW_UP" ? when(a.note) : a.note}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-end gap-2">
          <Select
            aria-label="Owner"
            className="w-56"
            value={lead.assignedToId ?? ""}
            disabled={state.isLoading}
            onChange={(e) =>
              void run("assign", { userId: e.target.value || null })
            }
          >
            <option value="">Nobody</option>
            {(assignees.data ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
                {u.id === me?.id ? " (me)" : ""}
              </option>
            ))}
          </Select>
        </div>

        {lead.nextStatuses.length > 0 ? (
          <div className="flex flex-wrap items-end gap-2">
            <Select
              aria-label="Move to"
              className="w-44"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            >
              <option value="">Move to…</option>
              {lead.nextStatuses.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </Select>
            <Input
              aria-label={to === "LOST" ? "Why it was lost" : "Note (optional)"}
              placeholder={
                to === "LOST" ? "Why it was lost" : "Note (optional)"
              }
              className="w-64"
              maxLength={300}
              value={why}
              onChange={(e) => setWhy(e.target.value)}
            />
            <Button
              size="sm"
              disabled={!to || state.isLoading}
              onClick={() =>
                void run(
                  "status",
                  to === "LOST"
                    ? { status: to, lostReason: why }
                    : { status: to, ...(why ? { note: why } : {}) },
                  () => {
                    setTo("");
                    setWhy("");
                  },
                )
              }
            >
              Save
            </Button>
          </div>
        ) : null}

        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              "notes",
              {
                type: noteType,
                note,
                ...(followUp
                  ? { nextFollowUpAt: new Date(followUp).toISOString() }
                  : {}),
              },
              () => {
                setNote("");
                setFollowUp("");
              },
            );
          }}
        >
          <div className="flex gap-2">
            <Select
              aria-label="Kind"
              className="w-32"
              value={noteType}
              onChange={(e) => setNoteType(e.target.value as "CALL" | "NOTE")}
            >
              <option value="CALL">Call</option>
              <option value="NOTE">Note</option>
            </Select>
            <label className="flex items-center gap-2">
              Follow up
              <Input
                type="datetime-local"
                className="w-56"
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
              />
            </label>
          </div>
          <Textarea
            aria-label="What happened"
            placeholder="What happened"
            rows={3}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={note.trim().length < 3 || state.isLoading}
          >
            Add to history
          </Button>
        </form>

        {lead.canConvert ? (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run("convert", { orderNumber }, () => setOrderNumber(""));
            }}
          >
            <Input
              aria-label="Order number it became"
              placeholder="Order number it became"
              className="w-56"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
            />
            <Button
              type="submit"
              size="sm"
              disabled={orderNumber.trim().length < 3 || state.isLoading}
            >
              Mark converted
            </Button>
          </form>
        ) : null}

        <LeadQuotes leadId={lead.id} open={lead.canConvert} />
      </div>
    </div>
  );
}

/** A lead that came by phone, in person or on social media. */
function NewLead({ onDone }: { onDone: () => void }) {
  const [create, state] = useCreateLeadMutation();
  const [source, setSource] = useState("PHONE");
  const keys = { ...t.errors, ...t.inquiry.errors } as Record<string, string>;
  const form = useForm<InquiryValues>({
    resolver: zodResolver(inquirySchema),
    defaultValues: {
      topic: "CUSTOM_CAKE",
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
  const submit = form.handleSubmit(async (v) => {
    try {
      // JSON leaves out undefined: no honeypot field on a staff entry.
      await create({
        ...toInquiryBody(v),
        website: undefined,
        source,
      }).unwrap();
      onDone();
    } catch {
      // The notice says why (D-110).
    }
  });
  return (
    <form
      onSubmit={submit}
      noValidate
      className="grid gap-4 rounded-lg border border-biscuit bg-ivory p-4 md:grid-cols-3"
    >
      <Field id="lead-source" label="Came by">
        <Select
          id="lead-source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="lead-topic" label="About" error={err("topic")}>
        <Select id="lead-topic" {...form.register("topic")}>
          {TOPICS.map((k) => (
            <option key={k} value={k}>
              {label(k)}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="lead-name" label="Name" error={err("name")}>
        <Input id="lead-name" {...form.register("name")} />
      </Field>
      <Field id="lead-phone" label="Mobile" error={err("phone")}>
        <Input id="lead-phone" type="tel" {...form.register("phone")} />
      </Field>
      <Field id="lead-email" label="Email" error={err("email")}>
        <Input id="lead-email" type="email" {...form.register("email")} />
      </Field>
      <Field id="lead-company" label="Company" error={err("company")}>
        <Input id="lead-company" {...form.register("company")} />
      </Field>
      <div className="md:col-span-3">
        <Field id="lead-message" label="What they want" error={err("message")}>
          <Textarea id="lead-message" rows={3} {...form.register("message")} />
        </Field>
      </div>
      <Field id="lead-date" label="Needed on" error={err("eventDate")}>
        <Input id="lead-date" type="date" {...form.register("eventDate")} />
      </Field>
      <Field id="lead-qty" label="Quantity" error={err("quantity")}>
        <Input
          id="lead-qty"
          inputMode="numeric"
          {...form.register("quantity")}
        />
      </Field>
      <Field id="lead-budget" label="Budget (৳)" error={err("budget")}>
        <Input
          id="lead-budget"
          inputMode="decimal"
          {...form.register("budget")}
        />
      </Field>
      <div className="md:col-span-3">
        <Button type="submit" disabled={state.isLoading}>
          Save lead
        </Button>
      </div>
    </form>
  );
}
