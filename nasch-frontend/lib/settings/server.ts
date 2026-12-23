import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { get } from "../catalogue/server";
import type { StoreContact } from "../seo";

/**
 * The store's public settings (`GET /settings/public`), cached like other
 * public reads. A setting that is switched off arrives as null. When the API
 * cannot answer, the page renders without them rather than failing.
 */
export async function getStoreContact(): Promise<StoreContact> {
  "use cache";
  cacheLife("minutes");
  cacheTag("settings");
  try {
    const r = await get<Record<string, unknown>>("/settings/public", "bn");
    const text = (k: string) =>
      typeof r?.data?.[k] === "string" ? (r.data[k] as string) : null;
    return {
      name: text("store.name"),
      supportPhone: text("store.supportPhone"),
      supportEmail: text("store.supportEmail"),
    };
  } catch {
    return {};
  }
}
