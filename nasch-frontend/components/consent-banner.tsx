"use client";

import { useState, useSyncExternalStore } from "react";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui/button";
import {
  hasAnalyticsTags,
  hasTags,
  needsChoice,
  type Consent,
} from "@/lib/analytics/consent";
import {
  chooseConsent,
  currentConsent,
  isOptedOut,
  subscribeConsent,
  TAGS,
} from "@/lib/analytics/vendors";

// Whether the visitor reopened the panel from the footer (one per page).
let reopened = false;
const panel = new Set<() => void>();
function setReopened(v: boolean) {
  reopened = v;
  panel.forEach((f) => f());
}

interface Snap {
  consent: Consent | null;
  optedOut: boolean;
  reopened: boolean;
}

/** The stored choice, the opt-out signal and the panel state; null on the server. */
function useConsentState(): Snap | null {
  const key = useSyncExternalStore(
    (fn) => {
      const off = subscribeConsent(fn);
      panel.add(fn);
      return () => {
        off();
        panel.delete(fn);
      };
    },
    // A string snapshot, so an unchanged store compares equal.
    () => JSON.stringify([currentConsent(), isOptedOut(), reopened]),
    () => "",
  );
  if (!key) return null;
  const [consent, optedOut, open] = JSON.parse(key) as [
    Consent | null,
    boolean,
    boolean,
  ];
  return { consent, optedOut, reopened: open };
}

/**
 * Asks before any third-party tag loads (M-44). Shown only when a tag is
 * configured, the browser has not opted out (GPC/DNT) and no choice is on
 * record, or when reopened from the footer. "Necessary only" is exactly as
 * prominent as "Accept".
 */
export function ConsentBanner() {
  const s = useConsentState();
  if (!s) return null;
  if (!s.reopened && !needsChoice(TAGS, s.consent, s.optedOut)) return null;
  return (
    <Panel
      key={s.reopened ? "reopened" : "ask"}
      initial={s.consent}
      detailed={s.reopened}
    />
  );
}

function Panel({
  initial,
  detailed,
}: {
  initial: Consent | null;
  detailed: boolean;
}) {
  const { t } = useLocale();
  const c = t.consent;
  const [details, setDetails] = useState(detailed);
  const [analytics, setAnalytics] = useState(!!initial?.analytics);
  const [marketing, setMarketing] = useState(!!initial?.marketing);

  const decide = (a: boolean, m: boolean) => {
    chooseConsent(a, m);
    setReopened(false);
  };

  return (
    <section
      aria-labelledby="consent-title"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-biscuit bg-ivory px-4 py-4 shadow-lg"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3">
        <h2 id="consent-title" className="font-medium">
          {c.title}
        </h2>
        <p className="max-w-3xl text-sm text-cocoa/80">{c.body}</p>
        {details ? (
          <div className="flex flex-col gap-2 text-sm">
            {hasAnalyticsTags(TAGS) ? (
              <Choice
                label={c.analytics}
                hint={c.analyticsHint}
                checked={analytics}
                onChange={setAnalytics}
              />
            ) : null}
            {TAGS.metaPixel ? (
              <Choice
                label={c.marketing}
                hint={c.marketingHint}
                checked={marketing}
                onChange={setMarketing}
              />
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {details ? (
            <Button size="sm" onClick={() => decide(analytics, marketing)}>
              {c.save}
            </Button>
          ) : (
            <>
              <Button size="sm" onClick={() => decide(true, true)}>
                {c.acceptAll}
              </Button>
              <Button size="sm" onClick={() => decide(false, false)}>
                {c.necessaryOnly}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDetails(true)}
              >
                {c.choose}
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Choice({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2">
      <input
        type="checkbox"
        className="mt-0.5 size-4 accent-cocoa"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="font-medium">{label}</span>
        <span className="block text-cocoa/70">{hint}</span>
      </span>
    </label>
  );
}

/** Footer control to change the choice later; absent when there is nothing to choose. */
export function ConsentSettingsButton() {
  const { t } = useLocale();
  const s = useConsentState();
  if (!s || !hasTags(TAGS) || s.optedOut) return null;
  return (
    <button
      type="button"
      className="underline-offset-4 hover:underline"
      onClick={() => setReopened(true)}
    >
      {t.consent.settings}
    </button>
  );
}
