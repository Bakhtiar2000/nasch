import { FooterHelloCard } from "@/components/footer-hello-card";
import { getStoreContact, getWhatsApp } from "@/lib/settings/server";
import { whatsAppUrl } from "@/lib/social";
import { siteConfig } from "@/site.config";

/** Coco's card in the footer (D-113), from the store's public settings. */
export async function FooterHello() {
  if (!siteConfig.delight.mascot) return null;
  const [contact, chat] = await Promise.all([getStoreContact(), getWhatsApp()]);
  const text = (v: string | null | undefined) => v?.trim() || null;
  return (
    <FooterHelloCard
      phone={text(contact.supportPhone)}
      email={text(contact.supportEmail)}
      whatsApp={chat ? whatsAppUrl(chat) : null}
    />
  );
}
