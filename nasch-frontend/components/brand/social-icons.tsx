import type { SocialLink, SocialNetwork } from "@/lib/social";
import { t } from "@/lib/messages";
import { cn } from "@/lib/utils";

/** Simple drawn marks for each network (lucide no longer ships brand icons). */
export function SocialIcon({
  network,
  className,
}: {
  network: SocialNetwork | "whatsapp";
  className?: string;
}) {
  const p = {
    className,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
    focusable: false,
  } as const;
  switch (network) {
    case "facebook":
      return (
        <svg {...p} fill="currentColor">
          <path d="M14.2 8.1h2.9V4.6h-3c-2.6 0-4.2 1.7-4.2 4.3v2.2H7.4v3.5h2.5V21h3.7v-6.4h2.9l.5-3.5h-3.4V9.1c0-.6.2-1 .6-1Z" />
        </svg>
      );
    case "instagram":
      return (
        <svg {...p} fill="none" stroke="currentColor" strokeWidth="1.9">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4.1" />
          <circle
            cx="17.3"
            cy="6.7"
            r="1.1"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      );
    case "tiktok":
      return (
        <svg {...p} fill="currentColor">
          <path d="M16.4 3c.4 2.2 1.8 3.7 4 3.9V10c-1.5 0-2.9-.4-4-1.2v6.4a5.8 5.8 0 1 1-5.8-5.8l.9.1v3.2a2.7 2.7 0 1 0 1.9 2.6V3h3Z" />
        </svg>
      );
    case "youtube":
      return (
        <svg {...p} fill="currentColor" fillRule="evenodd">
          <path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.8 12 4.8 12 4.8s-5.9 0-7.6.4a2.8 2.8 0 0 0-2 2C2 8.9 2 12 2 12s0 3.1.4 4.8a2.8 2.8 0 0 0 2 2c1.7.4 7.6.4 7.6.4s5.9 0 7.6-.4a2.8 2.8 0 0 0 2-2c.4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8ZM10 15.1V8.9l5.2 3.1L10 15.1Z" />
        </svg>
      );
    case "x":
      return (
        <svg {...p} fill="currentColor">
          <path d="M3.8 3.5h5.1l4 5.6 4.8-5.6h1.9l-5.8 6.7 6.5 9.3h-5.1l-4.4-6.1-5.2 6.1H3.7l6.2-7.2-6.1-8.8Zm2.7 1.4 9.6 13.2h1.4L8 4.9H6.5Z" />
        </svg>
      );
    case "whatsapp":
      return (
        <svg {...p} fill="none">
          <path
            d="M12 2.8a9.2 9.2 0 0 0-7.9 13.9L3 21l4.4-1.1A9.2 9.2 0 1 0 12 2.8Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8.7 7.4c.2-.4.4-.4.6-.4h.5c.2 0 .4 0 .6.4l.8 1.9c.1.2.1.4 0 .6l-.4.6c-.1.2-.1.4 0 .6.5.9 1.2 1.7 2.1 2.2.2.1.4.1.6 0l.6-.5c.2-.1.4-.2.6-.1l1.9.9c.3.1.3.3.3.5 0 .3-.1 1-.6 1.4-.5.4-1.2.7-2 .5-1.9-.4-3.6-1.6-4.8-3.1-.8-1-1.4-2.2-1.4-3.4 0-.9.3-1.4.6-1.7Z"
            fill="currentColor"
          />
        </svg>
      );
  }
}

/** The store's social profiles as a row of round icon links. */
export function SocialLinks({
  links,
  tone = "dark",
  className,
}: {
  links: SocialLink[];
  /** "light" on cocoa sections (the footer). */
  tone?: "dark" | "light";
  className?: string;
}) {
  if (!links.length) return null;
  return (
    <ul className={cn("flex flex-wrap items-center gap-2.5", className)}>
      {links.map((l, i) => {
        const name = t.social[l.network];
        return (
          <li
            key={l.network}
            className="crumb"
            style={{ "--i": i } as React.CSSProperties}
          >
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer me"
              aria-label={t.social.on(name)}
              title={name}
              className={cn(
                "wiggle-hover inline-flex size-11 items-center justify-center rounded-full border transition-[background-color,color,border-color,transform,box-shadow] duration-300 ease-soft hover:-translate-y-1 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-95",
                tone === "light"
                  ? "border-ivory/25 text-cream hover:border-gold hover:bg-gold hover:text-cocoa focus-visible:outline-gold"
                  : "border-biscuit text-cocoa hover:border-cocoa hover:bg-cocoa hover:text-ivory focus-visible:outline-burgundy",
              )}
            >
              <SocialIcon network={l.network} className="size-[1.15rem]" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
