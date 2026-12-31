"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { TURNSTILE_SCRIPT } from "@/lib/bot-check";
import { t } from "@/lib/messages";
import { useBotCheckConfigQuery } from "@/lib/store/bot-check-api";

interface Turnstile {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | null = null;

/** Loads Cloudflare's script once, only on a page that needs the check. */
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.onload = () =>
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error("turnstile"));
    script.onerror = () => {
      loading = null;
      reject(new Error("turnstile"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export interface BotCheck {
  /** The widget's place in the form; null while the check is off. */
  element: ReactNode;
  /** The token to send, once Cloudflare has issued one. */
  token: string | null;
  /** Whether the shop asks for the check at all. */
  required: boolean;
  /** Whether the check could not load (blocked script, offline). */
  failed: boolean;
  /** Why the form cannot be sent yet (check still running or failed), or null. */
  blocker: string | null;
  /** Tokens are single use: call after every submit. */
  reset: () => void;
}

/**
 * Cloudflare Turnstile for a public form (M-60, D-93). Renders nothing and
 * loads nothing until the owner connects Turnstile. Most visitors never see
 * a challenge: the widget only appears when Cloudflare wants an interaction.
 * `enabled: false` (e.g. a signed-in checkout) skips it entirely.
 */
export function useBotCheck({
  enabled = true,
}: { enabled?: boolean } = {}): BotCheck {
  const { data } = useBotCheckConfigQuery(undefined, { skip: !enabled });
  const siteKey = (enabled && data?.siteKey) || null;
  const holder = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!siteKey || !holder.current) return;
    let cancelled = false;
    loadTurnstile()
      .then((ts) => {
        if (cancelled || !holder.current) return;
        widget.current = ts.render(holder.current, {
          sitekey: siteKey,
          appearance: "interaction-only",
          size: "flexible",
          "refresh-expired": "auto",
          callback: (t: string) => {
            setToken(t);
            setFailed(false);
          },
          "expired-callback": () => setToken(null),
          "error-callback": () => {
            setToken(null);
            setFailed(true);
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  const reset = useCallback(() => {
    setToken(null);
    if (widget.current) window.turnstile?.reset(widget.current);
  }, []);

  return {
    element: siteKey ? <div ref={holder} className="empty:hidden" /> : null,
    token,
    required: siteKey !== null,
    failed,
    blocker:
      siteKey !== null && !token
        ? failed
          ? t.errors.botFailed
          : t.errors.botWait
        : null,
    reset,
  };
}
