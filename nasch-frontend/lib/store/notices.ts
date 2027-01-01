import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { t } from "../messages";

/**
 * Who tells the person how a change went (D-110). Every POST, PUT, PATCH or
 * DELETE made through RTK Query ends in a notice carrying the API's own
 * `message`, success or failure, unless its endpoint says otherwise:
 *
 * - `"all"` (the default): the notice says both.
 * - `"success"`: the form shows failures itself, because it acts on them
 *   (sign-in asks for a code on 428, checkout lists what ran out).
 * - `"errors"`: the screen shows its own success notice, with an action
 *   (Undo, View basket), built from the API's message (`withMessage`).
 * - `"none"`: background calls nobody asked to see (price quotes, clicks).
 *
 * Reads (GET) never make a notice: a list that fails says so in its place.
 */
export type Notify = "all" | "success" | "errors" | "none";

/** `extraOptions` every endpoint may set. */
export interface ApiExtra {
  notify?: Notify;
}

export interface Notice {
  text: string;
  tone: "success" | "error";
}

/** The `message` of a `sendResponse` envelope, if it has a usable one. */
export function messageOf(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const m = (body as { message?: unknown }).message;
  return typeof m === "string" && m.trim() ? m.trim() : null;
}

/** The message to show for a failed call — the server's, never a stack. */
export function apiMessage(error: unknown, fallback: string): string {
  const e = error as FetchBaseQueryError | undefined;
  const body = e && "data" in e ? (e.data as { message?: unknown }) : undefined;
  const m = body?.message;
  if (Array.isArray(m)) return String(m[0] ?? fallback);
  return typeof m === "string" && m ? m : fallback;
}

/** What a failed call says: the API's reason, or why there is none. */
export function errorText(error: FetchBaseQueryError): string {
  if (error.status === "FETCH_ERROR" || error.status === "TIMEOUT_ERROR")
    return t.errors.network;
  return apiMessage(error, t.errors.generic);
}

/**
 * The notice one finished call makes, or null. `type` and `method` come from
 * the base query; `result` is what it returned.
 */
export function noticeFor(
  type: "query" | "mutation",
  method: string,
  result: { data?: unknown; error?: FetchBaseQueryError },
  notify: Notify = "all",
): Notice | null {
  if (type !== "mutation" || method.toUpperCase() === "GET") return null;
  if (result.error) {
    if (notify !== "all" && notify !== "errors") return null;
    return { text: errorText(result.error), tone: "error" };
  }
  if (notify !== "all" && notify !== "success") return null;
  const text = messageOf(result.data);
  return text ? { text, tone: "success" } : null;
}

/**
 * For `.catch` after a change: its notice already said what went wrong
 * (D-110), so the screen has nothing more to do.
 */
export const shownByNotice = (): void => undefined;
