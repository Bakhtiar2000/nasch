"use client";

import Link from "next/link";
import { useState } from "react";
import { WithStore } from "@/components/store-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiMessage } from "@/lib/store/base-api";
import {
  useConfirmSubscriptionMutation,
  useMarketingPrefsQuery,
  useSetMarketingPrefsMutation,
  useSubscribeMutation,
  useUnsubscribeMutation,
} from "@/lib/store/engagement-api";
import { useAppSelector } from "@/lib/store/hooks";
import { t } from "@/lib/messages";
import { useBotCheck } from "@/components/bot-check/use-bot-check";
import { cn } from "@/lib/utils";
import { Loading } from "@/components/ui/loading";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Signup() {
  const n = t.newsletter;
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [subscribe, s] = useSubscribeMutation();
  const bot = useBotCheck();
  return (
    <form data-clarity-mask="true"
      noValidate
      className="flex w-full flex-wrap items-start justify-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!EMAIL.test(email.trim())) {
          setProblem(t.errors.email);
          return;
        }
        if (bot.blocker) {
          setProblem(bot.blocker);
          return;
        }
        setProblem(null);
        try {
          await subscribe({
            email: email.trim(),
            ...(website ? { website } : {}),
            botCheck: bot.token,
          }).unwrap();
          setEmail("");
        } catch {
          bot.reset(); // the notice says why (D-110)
        }
      }}
    >
      <label htmlFor="newsletter-email" className="sr-only">
        {n.email}
      </label>
      <Input
        id="newsletter-email"
        type="email"
        autoComplete="email"
        placeholder={n.email}
        className="min-w-0 flex-1 rounded-full px-5"
        value={email}
        aria-invalid={!!problem}
        aria-describedby={problem ? "newsletter-error" : undefined}
        onChange={(e) => setEmail(e.target.value)}
      />
      <div
        aria-hidden
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label htmlFor="newsletter-website">Website</label>
        <input
          id="newsletter-website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={s.isLoading}>
        {n.submit}
      </Button>
      {bot.element ? <div className="w-full">{bot.element}</div> : null}
      {problem ? (
        <p
          id="newsletter-error"
          role="alert"
          className="w-full text-sm text-burgundy"
        >
          {problem}
        </p>
      ) : null}
    </form>
  );
}

/** Email sign-up; nothing is sent until the address confirms (double opt-in). */
/**
 * The homepage's sign-up band (D-81): a full-width colour, centred words,
 * one email field. Staff may change the words and the colour.
 */
export function NewsletterSignup({
  eyebrow,
  title,
  text,
  band = "bg-biscuit/45 text-cocoa",
  eyebrowClass = "text-burgundy",
  className,
}: {
  eyebrow?: string | null;
  title?: string | null;
  text?: string | null;
  /** Background and text colour classes of the band. */
  band?: string;
  eyebrowClass?: string;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="newsletter-title"
      className={cn("full-bleed", band, className)}
    >
      <div className="reveal mx-auto max-w-2xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <p className={cn("eyebrow", eyebrowClass)}>{eyebrow ?? t.tagline}</p>
        <h2
          id="newsletter-title"
          className="mt-4 text-balance font-display text-4xl font-normal tracking-tight sm:text-5xl"
        >
          {title ?? t.newsletter.title}
        </h2>
        <p className="mx-auto mb-8 mt-4 max-w-md opacity-80">
          {text ?? t.newsletter.hint}
        </p>
        <div className="relative mx-auto flex max-w-md justify-center">
          <WithStore>
            <Signup />
          </WithStore>
        </div>
      </div>
    </section>
  );
}

function Confirm({ token }: { token: string | null }) {
  const n = t.newsletter;
  const [confirm, s] = useConfirmSubscriptionMutation();
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!token) return <p role="alert">{n.badLink}</p>;
  if (done) return <p role="status">{n.confirmed}</p>;
  return (
    <div className="space-y-3">
      {/* A button, not an automatic request: mail scanners open links. */}
      <Button
        disabled={s.isLoading}
        onClick={async () => {
          setProblem(null);
          try {
            await confirm(token).unwrap();
            setDone(true);
          } catch (e) {
            // This page stays quiet (D-110): the answer is shown here.
            setProblem(apiMessage(e, t.errors.generic));
          }
        }}
      >
        {n.confirmButton}
      </Button>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

export function ConfirmSubscription(props: { token: string | null }) {
  return (
    <WithStore>
      <Confirm {...props} />
    </WithStore>
  );
}

function Unsub({
  email,
  token,
}: {
  email: string | null;
  token: string | null;
}) {
  const n = t.newsletter;
  const [unsubscribe, s] = useUnsubscribeMutation();
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!email || !token) return <p role="alert">{n.badLink}</p>;
  if (done) return <p role="status">{n.unsubscribed}</p>;
  return (
    <div className="space-y-3">
      <p>{n.unsubscribeHint.replace("{email}", email)}</p>
      <Button
        variant="outline"
        disabled={s.isLoading}
        onClick={async () => {
          setProblem(null);
          try {
            await unsubscribe({ email, token }).unwrap();
            setDone(true);
          } catch (e) {
            // This page stays quiet (D-110): the answer is shown here.
            setProblem(apiMessage(e, t.errors.generic));
          }
        }}
      >
        {n.unsubscribeButton}
      </Button>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

export function UnsubscribePanel(props: {
  email: string | null;
  token: string | null;
}) {
  return (
    <WithStore>
      <Unsub {...props} />
    </WithStore>
  );
}

function Prefs() {
  const n = t.newsletter;
  const { user, status } = useAppSelector((s) => s.auth);
  const { data, isLoading, isError, error } = useMarketingPrefsQuery(
    undefined,
    { skip: !user },
  );
  const [save, s] = useSetMarketingPrefsMutation();
  const [problem, setProblem] = useState<string | null>(null);
  if (status === "loading" || isLoading) return <Loading />;
  if (!user)
    return (
      <Button asChild>
        <Link
          href={`/login?next=${encodeURIComponent("/account/preferences")}`}
        >
          {t.nav.signIn}
        </Link>
      </Button>
    );
  if (isError)
    return (
      <p role="alert" className="text-burgundy">
        {apiMessage(error, t.errors.generic)}
      </p>
    );
  if (!data) return null;
  const row = (
    key: "email" | "sms",
    label: string,
    item: { verified: boolean; granted: boolean } | null,
    shown: string | undefined,
  ) => (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-sm text-cocoa/70">
          {!item ? n.noAddress : shown}
          {item && !item.verified && !item.granted ? ` · ${n.notVerified}` : ""}
        </p>
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={!!item?.granted}
          disabled={!item || (!item.verified && !item.granted) || s.isLoading}
          onChange={async (e) => {
            setProblem(null);
            try {
              await save({ [key]: e.target.checked }).unwrap();
            } catch {
              // The notice says why (D-110).
            }
          }}
        />
        <span className="sr-only">{label}</span>
      </label>
    </li>
  );
  return (
    <div className="max-w-xl space-y-2">
      <p className="text-sm text-cocoa/80">{n.prefsHint}</p>
      <ul className="divide-y divide-biscuit rounded-lg border border-biscuit bg-ivory px-4">
        {row("email", n.emailOffers, data.email, data.email?.address)}
        {row(
          "sms",
          n.smsOffers,
          data.sms,
          data.sms?.phone.replace(/^\+88/, ""),
        )}
      </ul>
      {problem ? (
        <p role="alert" className="text-burgundy">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

export function MarketingPreferences() {
  return (
    <WithStore>
      <Prefs />
    </WithStore>
  );
}
