"use client";

import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  answerConfirm,
  getConfirm,
  getServerConfirm,
  subscribeConfirm,
} from "@/lib/confirm";

/**
 * Shows `confirmAction()` questions. A native modal `<dialog>`: focus moves
 * into it and stays there, Escape or a click outside answers "no", and focus
 * returns to the button that asked. The safe choice has focus first.
 */
export function ConfirmHost() {
  const request = useSyncExternalStore(
    subscribeConfirm,
    getConfirm,
    getServerConfirm,
  );
  const ref = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (request && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
      cancel.current?.focus();
    } else if (!request && d.open) {
      if (typeof d.close === "function") d.close();
      else d.removeAttribute("open");
    }
  }, [request]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={request?.body ? `${id}-body` : undefined}
      onCancel={(e) => {
        e.preventDefault();
        answerConfirm(false);
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === e.currentTarget) answerConfirm(false);
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-biscuit bg-ivory p-0 text-cocoa shadow-lift backdrop:bg-cocoa/40"
    >
      {request ? (
        <div className="space-y-4 p-6">
          <h2 id={`${id}-title`} className="font-display text-xl font-semibold">
            {request.title}
          </h2>
          {request.body ? (
            <p id={`${id}-body`} className="text-sm text-cocoa/80">
              {request.body}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              ref={cancel}
              type="button"
              variant="outline"
              onClick={() => answerConfirm(false)}
            >
              {request.cancelLabel ?? "Cancel"}
            </Button>
            <Button
              type="button"
              className={
                request.tone === "danger"
                  ? "bg-burgundy hover:bg-burgundy/90"
                  : undefined
              }
              onClick={() => answerConfirm(true)}
            >
              {request.confirmLabel}
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
