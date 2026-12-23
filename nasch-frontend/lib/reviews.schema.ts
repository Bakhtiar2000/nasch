import { z } from "zod";

/**
 * Mirrors the backend's CreateReviewDto. Error messages are keys into
 * `messages.reviews.errors`, so the form shows them in the visitor's language.
 */
export const reviewSchema = z.object({
  rating: z
    .number({ message: "rating" })
    .int()
    .min(1, "rating")
    .max(5, "rating"),
  title: z.string().trim().max(120, "titleLong"),
  body: z.string().trim().min(10, "bodyShort").max(2000, "bodyLong"),
});
export type ReviewValues = z.infer<typeof reviewSchema>;

/** What is sent: an empty title is left out rather than stored blank. */
export const reviewPayload = (v: ReviewValues) => ({
  rating: v.rating,
  body: v.body.trim(),
  ...(v.title.trim() ? { title: v.title.trim() } : {}),
});

/** Mirrors ModerateReviewDto: taking a review down needs a reason its author sees. */
export const moderationSchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"]),
    note: z.string().trim().max(300),
  })
  .refine((v) => v.status !== "REJECTED" || v.note.length >= 3, {
    path: ["note"],
    message: "Say why it is not published",
  });

/** "{n} reviews" with the count put in; one review reads as such. */
export const reviewCount = (
  n: number,
  t: { count: string; one: string },
  format: (n: number) => string = String,
) => (n === 1 ? t.one : t.count.replace("{n}", format(n)));

/** Share of reviews at each star, as whole percentages for the bars. */
export function starShares(
  distribution: Record<string, number>,
): { stars: number; count: number; percent: number }[] {
  const total = Object.values(distribution).reduce((a, b) => a + b, 0);
  return [5, 4, 3, 2, 1].map((stars) => {
    const count = distribution[String(stars)] ?? 0;
    return {
      stars,
      count,
      percent: total ? Math.round((count / total) * 100) : 0,
    };
  });
}
