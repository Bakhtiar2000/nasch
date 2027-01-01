import { SocialIcon } from "@/components/brand/social-icons";
import { t } from "@/lib/messages";
import { getWhatsApp } from "@/lib/settings/server";
import { whatsAppUrl } from "@/lib/social";

/**
 * The WhatsApp chat, fixed bottom right (D-77), when staff set a number
 * (Settings → Social & WhatsApp). It opens the chat with the store's first message ready.
 * A soft ring pulses behind it (none for reduced motion), and the label slides
 * out on hover or focus. Only the round button takes the pointer: the hidden
 * label's room beside it does not, so pointing near it (at Coco in the
 * footer, say) shows nothing. It lifts above the phone's sticky add-to-basket bar
 * (globals.css, `.wa-float`).
 */
export async function WhatsAppButton() {
  const chat = await getWhatsApp();
  if (!chat) return null;
  return (
    <a
      href={whatsAppUrl(chat)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.social.chat}
      className="wa-float group pointer-events-none fixed bottom-5 end-5 z-40 inline-flex animate-pop-in items-center print:hidden sm:bottom-6 sm:end-6"
    >
      <span
        aria-hidden
        className="pointer-events-none me-3 hidden translate-x-2 rounded-full bg-ivory px-3.5 py-2 text-sm font-medium text-cocoa opacity-0 shadow-lift transition-[opacity,transform] duration-300 ease-soft group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 sm:inline"
      >
        {t.social.chatShort}
      </span>
      <span className="pointer-events-auto relative inline-flex size-14 items-center justify-center rounded-full bg-whatsapp text-ivory shadow-lift transition-transform duration-300 ease-soft group-hover:-translate-y-0.5 group-hover:scale-105 group-active:scale-95 group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-whatsapp">
        <span
          aria-hidden
          className="wa-pulse absolute inset-0 -z-10 rounded-full bg-whatsapp"
        />
        <SocialIcon network="whatsapp" className="size-7" />
      </span>
    </a>
  );
}
