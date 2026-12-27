/**
 * Social profiles and the WhatsApp chat (D-77), from the store's public
 * settings (`social.*`, `store.whatsapp*`). The API checks every value; this
 * reads them defensively, so an odd stored value only hides a link.
 */

export const SOCIAL_NETWORKS = [
  "facebook",
  "instagram",
  "tiktok",
  "youtube",
  "x",
] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];

export interface SocialLink {
  network: SocialNetwork;
  url: string;
}

const https = (v: unknown): string | null => {
  if (typeof v !== "string" || !v.trim()) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" && !u.username && !u.password
      ? u.toString()
      : null;
  } catch {
    return null;
  }
};

/** The profiles that are set, in a fixed order. */
export function socialLinks(settings: Record<string, unknown>): SocialLink[] {
  return SOCIAL_NETWORKS.flatMap((network) => {
    const url = https(settings[`social.${network}`]);
    return url ? [{ network, url }] : [];
  });
}

export interface WhatsApp {
  number: string;
  message: string;
}

/** The chat number and first message, when a number is set. */
export function whatsApp(settings: Record<string, unknown>): WhatsApp | null {
  const raw = settings["store.whatsappNumber"];
  const number = typeof raw === "string" ? raw.replace(/\D/g, "") : "";
  if (number.length < 8 || number.length > 15) return null;
  const m = settings["store.whatsappMessage"];
  return { number, message: typeof m === "string" ? m.trim() : "" };
}

/** The address that opens the chat, with the message ready to send. */
export const whatsAppUrl = (w: WhatsApp) =>
  `https://wa.me/${w.number}${w.message ? `?text=${encodeURIComponent(w.message)}` : ""}`;
