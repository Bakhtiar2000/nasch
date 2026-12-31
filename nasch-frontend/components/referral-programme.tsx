"use client";

import Link from "next/link";
import { useState } from "react";
import { WithStore } from "@/components/store-provider";
import { Button } from "@/components/ui/button";
import { formatDhakaDate, formatMoney } from "@/lib/format";
import { t } from "@/lib/messages";
import { apiMessage } from "@/lib/store/base-api";
import { useAppSelector } from "@/lib/store/hooks";
import {
  useJoinReferralMutation,
  useReferralQuery,
  type Referral,
} from "@/lib/store/referral-api";

const r = t.referral;

function pitch(d: Referral) {
  return r.pitch
    .replace("{percent}", `${d.percent}`)
    .replace(
      "{cap}",
      d.maxDiscount
        ? r.cap.replace("{amount}", formatMoney(d.maxDiscount))
        : "",
    )
    .replace("{days}", `${d.holdDays}`)
    .replace("{reward}", formatMoney(d.reward))
    .replace(
      "{minimum}",
      d.rewardMinSubtotal
        ? r.minimum.replace("{amount}", formatMoney(d.rewardMinSubtotal))
        : "",
    );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? r.copied : r.copy}
    </Button>
  );
}

function Share({ d }: { d: Referral & { code: string; link: string } }) {
  const text = r.shareText
    .replace("{percent}", `${d.percent}`)
    .replace("{code}", d.code);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <div className="space-y-4 rounded-lg border border-biscuit bg-ivory p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <p className="text-sm text-cocoa/70">{r.yourCode}</p>
          <p className="font-mono text-xl tracking-wider">{d.code}</p>
        </div>
        <CopyButton text={d.code} label={r.copyCode} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0">
          <p className="text-sm text-cocoa/70">{r.yourLink}</p>
          <p className="break-all text-sm">{d.link}</p>
        </div>
        <CopyButton text={d.link} label={r.copyLink} />
        {canShare ? (
          <Button
            type="button"
            onClick={() =>
              void navigator.share({ text, url: d.link }).catch(() => {})
            }
          >
            {r.share}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Programme() {
  const { user, status } = useAppSelector((s) => s.auth);
  const q = useReferralQuery(undefined, { skip: !user });
  const [join, joining] = useJoinReferralMutation();
  const [problem, setProblem] = useState<string | null>(null);
  if (status === "loading" || q.isLoading)
    return <p role="status">{t.common.loading}</p>;
  if (!user)
    return (
      <Button asChild>
        <Link href={`/login?next=${encodeURIComponent("/account/referral")}`}>
          {r.signIn}
        </Link>
      </Button>
    );
  if (q.isError || !q.data)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(q.error, t.errors.generic)}
      </p>
    );
  const d = q.data;
  if (!d.enabled && !d.code) return <p>{r.off}</p>;
  return (
    <div className="max-w-2xl space-y-6">
      {d.enabled ? <p>{pitch(d)}</p> : <p>{r.off}</p>}
      {d.code && d.link ? (
        d.enabled ? (
          <Share d={{ ...d, code: d.code, link: d.link }} />
        ) : null
      ) : (
        <div className="space-y-2">
          <Button
            type="button"
            disabled={joining.isLoading}
            onClick={async () => {
              setProblem(null);
              try {
                await join().unwrap();
              } catch (e) {
                setProblem(apiMessage(e, t.errors.generic));
              }
            }}
          >
            {joining.isLoading ? r.joining : r.join}
          </Button>
          {problem ? (
            <p role="alert" className="text-sm text-burgundy">
              {problem}
            </p>
          ) : null}
        </div>
      )}
      {d.code ? (
        <section className="space-y-3">
          <h2 className="font-display text-xl">{r.rewardsTitle}</h2>
          {d.pending ? (
            <p className="text-sm">
              {d.pending === 1
                ? r.pendingOne
                : r.pendingMany.replace("{n}", `${d.pending}`)}
            </p>
          ) : null}
          {d.rewards.length ? (
            <ul className="divide-y divide-biscuit rounded-lg border border-biscuit bg-ivory px-4">
              {d.rewards.map((w) => (
                <li
                  key={w.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium">
                      {r.reward
                        .replace("{amount}", formatMoney(w.amount))
                        .replace("{code}", w.code ?? "")}
                    </p>
                    {w.endsAt && w.state === "READY" ? (
                      <p className="text-sm text-cocoa/70">
                        {r.until.replace("{date}", formatDhakaDate(w.endsAt))}
                      </p>
                    ) : null}
                  </div>
                  <span className="text-sm">{r.state[w.state]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-cocoa/70">{r.noRewards}</p>
          )}
          <p className="text-sm text-cocoa/70">{r.rules}</p>
        </section>
      ) : null}
    </div>
  );
}

/** The account page for the referral programme (M-73, D-105). */
export function ReferralProgramme() {
  return (
    <WithStore>
      <Programme />
    </WithStore>
  );
}
