"use client";

import { useReportWebVitals } from "next/web-vitals";
import { optedOut } from "@/lib/analytics/core";
import { sampleOf, type VitalSample } from "@/lib/analytics/vitals";

const ENDPOINT = "/backend/vitals";
const BATCH = 10;

/** The latest value of each measure on this page load, by metric id. */
const latest = new Map<string, VitalSample>();
let listening = false;

function flush() {
  const samples = [...latest.values()];
  latest.clear();
  for (let i = 0; i < samples.length; i += BATCH) {
    const body = JSON.stringify({ samples: samples.slice(i, i + BATCH) });
    const sent =
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon(
        ENDPOINT,
        new Blob([body], { type: "application/json" }),
      );
    if (!sent)
      void fetch(ENDPOINT, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body,
      }).catch(() => undefined);
  }
}

// A stable reference, so Next never reports the same metric twice (its docs).
const report: Parameters<typeof useReportWebVitals>[0] = (metric) => {
  if (optedOut(navigator as Navigator & { globalPrivacyControl?: boolean }))
    return;
  const sample = sampleOf(
    metric as { name: string; value: number; navigationURL?: string },
    location.href,
    matchMedia("(max-width: 767px)").matches,
  );
  if (!sample) return;
  // CLS and INP are reported again as they grow; only the last value counts.
  latest.set(metric.id, sample);
  if (!listening) {
    listening = true;
    addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }
};

/**
 * Real-visitor page speed (D-86): LCP, INP, CLS, FCP and TTFB, sent when the
 * page is hidden, with the kind of page and screen only. Nothing with Global
 * Privacy Control or Do Not Track on. Storefront only.
 */
export function WebVitals() {
  useReportWebVitals(report);
  return null;
}
