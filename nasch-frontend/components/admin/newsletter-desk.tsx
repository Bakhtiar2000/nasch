"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useExportNewsletterMutation,
  useNewsletterQuery,
} from "@/lib/store/lead-api";
import { Loading } from "@/components/ui/loading";

const STATUSES = ["CONFIRMED", "PENDING", "UNSUBSCRIBED"];
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeZone: "Asia/Dhaka",
      })
    : "—";

/**
 * Who asked for the newsletter. The export is the sending list: confirmed
 * addresses whose latest consent still grants, each with its unsubscribe link.
 */
export function NewsletterDesk() {
  const user = useAppSelector((s) => s.auth.user);
  const [status, setStatus] = useState("CONFIRMED");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useNewsletterQuery({
    status,
    page,
  });
  const [exportCsv, ex] = useExportNewsletterMutation();
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Newsletter</h1>
        {can(user, "customers.export") ? (
          <Button
            type="button"
            variant="outline"
            disabled={ex.isLoading}
            onClick={() => {
              setProblem(null);
              void exportCsv()
                .unwrap()
                .then((csv) => {
                  const url = URL.createObjectURL(
                    new Blob([csv], { type: "text/csv;charset=utf-8" }),
                  );
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "nasch-newsletter.csv";
                  a.click();
                  URL.revokeObjectURL(url);
                })
                .catch((e) => setProblem(apiMessage(e, "Could not export")));
            }}
          >
            Export sending list (CSV)
          </Button>
        ) : null}
      </div>
      {data ? (
        <p className="flex flex-wrap gap-3 text-sm">
          {STATUSES.map((s) => (
            <Badge key={s}>
              {data.counts[s] ?? 0} {label(s).toLowerCase()}
            </Badge>
          ))}
        </p>
      ) : null}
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
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load subscribers")}
        </p>
      ) : null}
      {data && data.rows.length === 0 ? (
        <p className="text-cocoa/70">Nobody here yet.</p>
      ) : null}
      {data && data.rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-biscuit text-cocoa/70">
              <tr>
                <th className="py-2">Email</th>
                <th>Status</th>
                <th>Signed up</th>
                <th>Confirmed</th>
                <th>Unsubscribed</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id} className="border-b border-biscuit/60">
                  <td className="py-2">{r.email}</td>
                  <td>
                    <Badge>{label(r.status)}</Badge>
                  </td>
                  <td>{when(r.createdAt)}</td>
                  <td>{when(r.confirmedAt)}</td>
                  <td>{when(r.unsubscribedAt)}</td>
                </tr>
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
