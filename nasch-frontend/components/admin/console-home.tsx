"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Loading } from "@/components/ui/loading";
import { formatMoney } from "@/lib/format";
import { t } from "@/lib/messages";
import { apiMessage } from "@/lib/store/base-api";
import {
  SUMMARY_POLL_MS,
  useConsoleSummaryQuery,
  type ConsoleSummary,
} from "@/lib/store/console-api";
import { useAppSelector } from "@/lib/store/hooks";
import { cn } from "@/lib/utils";

interface Task {
  key: string;
  count: number;
  label: string;
  hint: string;
  href: string;
  /** Needs someone soon (orders, held, returns); the rest can wait a little. */
  urgent?: boolean;
}

/** The waiting work this account may see, in the order it should be done. */
export function tasksOf(s: ConsoleSummary): Task[] {
  const tasks: Task[] = [];
  if (s.orders) {
    tasks.push(
      {
        key: "confirm",
        count: s.orders.toConfirm,
        label: "Orders to confirm",
        hint: "Placed and waiting for someone to confirm them.",
        href: "/admin/orders?status=PENDING",
        urgent: true,
      },
      {
        key: "held",
        count: s.orders.held,
        label: "Orders on hold",
        hint: "Held for a call: a possible duplicate, a risk score or a staff hold.",
        href: "/admin/orders?held=true",
        urgent: true,
      },
      {
        key: "cash",
        count: s.orders.cashToCollect,
        label: "Cash to record",
        hint: "Delivered cash-on-delivery orders with no cash recorded yet.",
        href: "/admin/orders?status=DELIVERED&paymentMethod=COD&paymentStatus=UNPAID",
      },
    );
  }
  if (s.returns)
    tasks.push({
      key: "returns",
      count: s.returns.requested,
      label: "Returns asked for",
      hint: "Customers waiting for a decision.",
      href: "/admin/returns?status=REQUESTED",
      urgent: true,
    });
  if (s.moderation)
    tasks.push(
      {
        key: "reviews",
        count: s.moderation.reviews,
        label: "Reviews to moderate",
        hint: "Not shown on the shop until approved.",
        href: "/admin/reviews?status=PENDING",
      },
      {
        key: "questions",
        count: s.moderation.questions,
        label: "Questions to answer",
        hint: "Shoppers asking about a product.",
        href: "/admin/questions?status=PENDING",
      },
    );
  if (s.leads)
    tasks.push({
      key: "leads",
      count: s.leads.new,
      label: "New leads",
      hint: "Custom-order and bulk inquiries nobody has contacted yet.",
      href: "/admin/leads?status=NEW",
    });
  if (s.stock)
    tasks.push(
      {
        key: "low",
        count: s.stock.low,
        label: "Low on stock",
        hint: "At or below their own low-stock level.",
        href: "/admin/inventory?low=true",
      },
      {
        key: "lots",
        count: s.stock.expiringLots,
        label: "Lots expiring soon",
        hint: `Within ${s.stock.expiryWindowDays} days, or already expired.`,
        href: "/admin/lots",
      },
    );
  return tasks;
}

/**
 * The console home: what needs doing now, each linked to the list that shows
 * it (D-109). Only what this account may open is counted. Refreshes every
 * minute while open.
 */
export function ConsoleHome() {
  const user = useAppSelector((s) => s.auth.user);
  const { data, isLoading, isError, error } = useConsoleSummaryQuery(
    undefined,
    {
      pollingInterval: SUMMARY_POLL_MS,
      skipPollingIfUnfocused: true,
      skip: !user,
    },
  );
  if (!user) return null;
  const tasks = data ? tasksOf(data) : [];
  const waiting = tasks.filter((x) => x.count > 0);
  const clear = tasks.filter((x) => x.count === 0);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{t.admin.title}</h1>
        <p className="text-cocoa/80">
          {t.admin.welcome} <strong>{user.fullName}</strong>
        </p>
      </div>

      {isLoading ? <Loading rows={3} /> : null}
      {isError ? (
        <p role="alert" className="text-burgundy">
          {apiMessage(error, "Could not load what is waiting")}
        </p>
      ) : null}

      {data?.today ? (
        <section aria-labelledby="today" className="space-y-3">
          <h2 id="today" className="text-lg font-semibold">
            Today
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              href="/admin/reports"
              className="rounded-lg border border-biscuit bg-ivory p-4 hover:border-cocoa/40"
            >
              <p className="text-sm text-cocoa/70">Money received</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {formatMoney(data.today.moneyReceived)}
              </p>
            </Link>
            <Link
              href="/admin/reports"
              className="rounded-lg border border-biscuit bg-ivory p-4 hover:border-cocoa/40"
            >
              <p className="text-sm text-cocoa/70">Orders placed</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {data.today.ordersPlaced}
              </p>
            </Link>
          </div>
        </section>
      ) : null}

      {data ? (
        <section aria-labelledby="todo" className="space-y-3">
          <h2 id="todo" className="text-lg font-semibold">
            Needs doing
          </h2>
          {tasks.length === 0 ? (
            <p className="text-cocoa/80">
              Nothing here for your role. Ask the owner if you expected to see
              orders or stock.
            </p>
          ) : waiting.length === 0 ? (
            <p className="rounded-lg border border-biscuit bg-ivory p-4 text-cocoa/80">
              All clear. Nothing is waiting for you.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {waiting.map((x) => (
                <li key={x.key}>
                  <Link
                    href={x.href}
                    className={cn(
                      "group flex h-full items-start gap-4 rounded-lg border bg-ivory p-4 transition-colors hover:border-cocoa/40",
                      x.urgent ? "border-caramel" : "border-biscuit",
                    )}
                  >
                    <span className="font-display text-3xl font-semibold tabular-nums">
                      {x.count}
                    </span>
                    <span className="flex-1 space-y-0.5">
                      <span className="flex items-center gap-1 font-medium">
                        {x.label}
                        <ArrowRight
                          aria-hidden
                          className="size-4 transition-transform group-hover:translate-x-0.5"
                        />
                      </span>
                      <span className="block text-sm text-cocoa/70">
                        {x.hint}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {clear.length && waiting.length ? (
            <p className="text-sm text-cocoa/70">
              Nothing waiting:{" "}
              {clear.map((x) => x.label.toLowerCase()).join(", ")}.
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
