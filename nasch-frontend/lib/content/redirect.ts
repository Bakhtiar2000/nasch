import "server-only";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getRedirect } from "./server";

/**
 * Called where a page would 404: if staff redirected the old address (M-45),
 * go there; otherwise it is a 404.
 */
export async function redirectOrNotFound(path: string): Promise<never> {
  const r = await getRedirect(path).catch(() => null);
  if (r) {
    if (r.permanent) permanentRedirect(r.toPath);
    redirect(r.toPath);
  }
  notFound();
}
