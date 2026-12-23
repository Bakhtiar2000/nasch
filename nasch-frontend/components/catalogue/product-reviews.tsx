import { Stars } from "@/components/catalogue/stars";
import { MoreReviews, ReviewForm } from "@/components/catalogue/review-form";
import { ReviewItem } from "@/components/catalogue/review-item";
import { WithStore } from "@/components/store-provider";
import { getReviews } from "@/lib/catalogue/server";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { reviewCount, starShares } from "@/lib/reviews.schema";

/**
 * Approved reviews and the star summary, rendered on the server so search
 * engines and first paint see them. Writing one is a client island.
 */
export async function ProductReviews({
  slug,
  locale,
}: {
  slug: string;
  locale: Locale;
}) {
  const r = getMessages(locale).reviews;
  // Reviews are secondary: if they cannot be read, the product page still renders.
  const data = await getReviews(slug, locale).catch(() => null);
  if (!data) return null;
  const { summary, reviews, meta } = data;
  const fmt = (n: number) => formatNumber(n, locale);

  return (
    <section aria-labelledby="reviews-title" className="mt-12 space-y-6">
      <h2 id="reviews-title" className="font-display text-2xl font-semibold">
        {r.title}
      </h2>
      <div className="grid gap-8 md:grid-cols-3">
        <div className="space-y-4">
          {summary.count > 0 && summary.average ? (
            <div>
              <p className="text-3xl font-semibold">
                {formatNumber(Number(summary.average), locale)}{" "}
                <span className="text-base font-normal text-cocoa/70">
                  {r.outOf}
                </span>
              </p>
              <Stars
                value={Number(summary.average)}
                label={`${summary.average} ${r.outOf}`}
                className="text-xl"
              />
              <p className="text-sm text-cocoa/70">
                {reviewCount(summary.count, r, fmt)}
              </p>
              <ul className="mt-3 space-y-1 text-sm">
                {starShares(summary.distribution).map((s) => (
                  <li key={s.stars} className="flex items-center gap-2">
                    <span className="w-14 shrink-0">
                      {r.stars.replace("{n}", fmt(s.stars))}
                    </span>
                    <span
                      aria-hidden
                      className="h-2 flex-1 overflow-hidden rounded bg-biscuit/40"
                    >
                      <span
                        className="block h-full bg-caramel"
                        style={{ width: `${s.percent}%` }}
                      />
                    </span>
                    <span className="w-8 shrink-0 text-right text-cocoa/70">
                      {fmt(s.count)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-cocoa/80">{r.none}</p>
          )}
          <WithStore>
            <ReviewForm slug={slug} />
          </WithStore>
        </div>
        <div className="md:col-span-2">
          {reviews.length > 0 ? (
            <ul className="divide-y divide-biscuit/60">
              {reviews.map((x) => (
                <ReviewItem key={x.id} review={x} locale={locale} />
              ))}
            </ul>
          ) : null}
          {meta && meta.totalPages > 1 ? (
            <WithStore>
              <MoreReviews slug={slug} totalPages={meta.totalPages} />
            </WithStore>
          ) : null}
        </div>
      </div>
    </section>
  );
}
