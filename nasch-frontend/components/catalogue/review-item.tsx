import { Stars } from "@/components/catalogue/stars";
import type { PublicReview } from "@/lib/catalogue/types";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

/** One published review; used by the server list and the client "show more". */
export function ReviewItem({
  review,
  locale,
}: {
  review: PublicReview;
  locale: Locale;
}) {
  const r = getMessages(locale).reviews;
  return (
    <li className="space-y-1 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Stars
          value={review.rating}
          label={r.stars.replace("{n}", formatNumber(review.rating, locale))}
        />
        <span className="font-medium">{review.author}</span>
        {review.verified ? (
          <span className="text-sage">{r.verified}</span>
        ) : null}
        <time dateTime={review.createdAt} className="text-cocoa/70">
          {new Date(review.createdAt).toLocaleDateString(
            locale === "bn" ? "bn-BD" : "en-GB",
            { dateStyle: "medium", timeZone: "Asia/Dhaka" },
          )}
        </time>
      </div>
      {review.title ? <p className="font-medium">{review.title}</p> : null}
      <p className="whitespace-pre-line text-cocoa/90">{review.body}</p>
    </li>
  );
}
