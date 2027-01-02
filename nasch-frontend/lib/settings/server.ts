import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { get } from "../catalogue/server";
import type { StoreContact } from "../seo";
import { COCO_DEFAULTS, type CocoConfig } from "../coco/pick";
import { shopLocation, type ShopLocation } from "../shop-location";
import {
  socialLinks,
  whatsApp,
  type SocialLink,
  type WhatsApp,
} from "../social";

/**
 * The store's public settings (`GET /settings/public`), cached like other
 * public reads. A setting that is switched off arrives as null. When the API
 * cannot answer, the page renders without them rather than failing.
 */
async function publicSettings(): Promise<Record<string, unknown>> {
  "use cache";
  cacheLife("minutes");
  cacheTag("settings");
  try {
    return (await get<Record<string, unknown>>("/settings/public"))?.data ?? {};
  } catch {
    return {};
  }
}

export async function getStoreContact(): Promise<StoreContact> {
  const r = await publicSettings();
  const text = (k: string) =>
    typeof r[k] === "string" ? (r[k] as string) : null;
  return {
    name: text("store.name"),
    supportPhone: text("store.supportPhone"),
    supportEmail: text("store.supportEmail"),
  };
}

/** The shop customers can visit (D-87), or null until its address is set. */
export async function getShopLocation(): Promise<ShopLocation | null> {
  return shopLocation(await publicSettings());
}

/** Social profiles staff set (D-77), in display order. */
export async function getSocialLinks(): Promise<SocialLink[]> {
  return socialLinks(await publicSettings());
}

/** The WhatsApp chat, when a number is set. */
export async function getWhatsApp(): Promise<WhatsApp | null> {
  return whatsApp(await publicSettings());
}

/** `returns.windowDays` (days after delivery), or null when it cannot be read. */
export async function getReturnsWindowDays(): Promise<number | null> {
  const v = (await publicSettings())["returns.windowDays"];
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null;
}

/**
 * What Coco may say (D-117): the console's switches (on unless switched off)
 * and the festival greeting, when its text and both days are set.
 */
export async function getCocoConfig(): Promise<CocoConfig> {
  const r = await publicSettings();
  const on = (k: string, d: boolean) =>
    typeof r[k] === "boolean" ? (r[k] as boolean) : d;
  const text = (k: string) =>
    typeof r[k] === "string" ? (r[k] as string) : "";
  const greeting = {
    text: text("coco.greetingText").trim(),
    from: text("coco.greetingFrom"),
    to: text("coco.greetingTo"),
  };
  return {
    orderUpdates: on("coco.orderUpdates", COCO_DEFAULTS.orderUpdates),
    occasions: on("coco.occasions", COCO_DEFAULTS.occasions),
    welcomeBack: on("coco.welcomeBack", COCO_DEFAULTS.welcomeBack),
    basket: on("coco.basket", COCO_DEFAULTS.basket),
    signInNudge: on("coco.signInNudge", COCO_DEFAULTS.signInNudge),
    greeting: greeting.text && greeting.from && greeting.to ? greeting : null,
  };
}
