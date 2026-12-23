import "server-only";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { localePath, type Locale } from "../i18n";
import { getRedirect } from "./server";

/**
 * Called where a page would 404: if staff redirected the old address (M-45),
 * go there in the same language; otherwise it is a 404.
 */
export async function redirectOrNotFound(
  lang: Locale,
  path: string,
): Promise<never> {
  const r = await getRedirect(path).catch(() => null);
  if (r) {
    const to = r.toPath.startsWith("/") ? localePath(lang, r.toPath) : r.toPath;
    if (r.permanent) permanentRedirect(to);
    redirect(to);
  }
  notFound();
}
