"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useAbandonedCartsQuery,
  type AbandonedReport,
} from "@/lib/store/settings-api";
import { Loading } from "@/components/ui/loading";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Dhaka",
      })
    : "—";

/**
 * Baskets left behind, and whether reminders brought them back. Guests'
 * baskets are listed too (D-114), named when their browser is known; only
 * signed-in customers who agreed to offers are reminded.
 */
export function AbandonedCarts() {
  const user = useAppSelector((s) => s.auth.user);
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useAbandonedCartsQuery(page);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Abandoned baskets</h1>
      {isLoading ? <Loading /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load baskets")}
        </p>
      ) : null}
      {data ? (
        <>
          <div className="space-y-1 rounded-lg border border-biscuit bg-ivory p-4 text-sm">
            <p>
              Reminders are <strong>{data.enabled ? "on" : "off"}</strong>
              {data.enabled
                ? `: first after ${data.rule.firstAfterHours} h, then every ${data.rule.repeatAfterHours} h, at most ${data.rule.maxReminders} per basket, none after ${data.rule.stopAfterDays} days.`
                : "."}{" "}
              Only signed-in customers who agreed to offers get one; guests’
              baskets are listed so you can see them, and named when the same
              browser has ordered or signed in before.
              {can(user, "settings.manage") ? (
                <>
                  {" "}
                  <Link className="underline" href="/admin/settings">
                    Change in settings
                  </Link>
                </>
              ) : null}
            </p>
            <p>
              Last 30 days: {data.last30Days.remindersSent} reminders to{" "}
              {data.last30Days.basketsReminded} baskets;{" "}
              {data.last30Days.basketsRecovered} were followed by an order
              within a week.
            </p>
          </div>
          {data.rows.length === 0 ? (
            <p className="text-cocoa/70">No baskets waiting right now.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-biscuit text-cocoa/70">
                  <tr>
                    <th className="py-2">Customer</th>
                    <th>Items</th>
                    <th>Last touched</th>
                    <th>Reminders</th>
                    <th>Last reminder</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.cartId} className="border-b border-biscuit/60">
                      <td className="py-2">
                        <Who row={r} />
                      </td>
                      <td>{r.items}</td>
                      <td>{when(r.lastActivityAt)}</td>
                      <td>
                        <Badge>{r.remindersSent}</Badge>
                      </td>
                      <td>{when(r.lastReminderAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.meta.totalPages > 1 ? (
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
        </>
      ) : null}
    </div>
  );
}

function Who({ row: r }: { row: AbandonedReport["rows"][number] }) {
  const name = r.customer?.name ?? r.guestContact?.name ?? null;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span>{name ?? (r.guest ? "Unknown guest" : "—")}</span>
      {r.guestContact ? (
        <span className="text-cocoa/70">{r.guestContact.phone}</span>
      ) : null}
      {r.guest ? <Badge>Guest</Badge> : null}
    </span>
  );
}
