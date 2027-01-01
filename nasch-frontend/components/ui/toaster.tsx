"use client";

import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  dismissToast,
  getServerToasts,
  getToasts,
  subscribeToasts,
} from "@/lib/toast";

/**
 * Where `toast()` notices appear: top right (top centre on phones), newest
 * last, above the header. Not at the bottom, where the WhatsApp button, the
 * cookie banner and the console's save bars sit. The region is always in the
 * page, so screen readers announce what arrives.
 */
export function Toaster() {
  const items = useSyncExternalStore(
    subscribeToasts,
    getToasts,
    getServerToasts,
  );
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 top-4 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:end-6 sm:top-6 sm:items-end print:hidden"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto flex max-w-sm animate-pop-in items-start gap-3 rounded-lg px-4 py-3 text-sm shadow-lift",
            t.tone === "error"
              ? "bg-burgundy text-ivory"
              : "bg-cocoa text-ivory",
          )}
        >
          <p className="flex-1">{t.text}</p>
          {t.action ? (
            <button
              type="button"
              onClick={() => {
                dismissToast(t.id);
                t.action?.run();
              }}
              className="-my-0.5 rounded px-1.5 py-0.5 font-semibold text-gold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-gold"
            >
              {t.action.label}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => dismissToast(t.id)}
            className="-me-1 rounded p-0.5 text-ivory/80 hover:text-ivory focus-visible:outline-2 focus-visible:outline-gold"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
