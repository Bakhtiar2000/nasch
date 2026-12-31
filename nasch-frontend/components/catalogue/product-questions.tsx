import { QuestionForm } from "@/components/catalogue/question-form";
import { WithStore } from "@/components/store-provider";
import { getQuestions } from "@/lib/catalogue/server";
import { t } from "@/lib/messages";

/**
 * Answered questions about the product (D-90), rendered on the server so
 * shoppers and search engines read them. Asking is a client island. The
 * shop's own entries (allergens, storage) come first.
 */
export async function ProductQuestions({ slug }: { slug: string }) {
  const q = t.questions;
  // Secondary content: if it cannot be read, the product page still renders.
  const items = await getQuestions(slug).catch(() => null);
  if (!items) return null;

  return (
    <section
      id="questions"
      aria-labelledby="questions-title"
      className="reveal mt-20 scroll-mt-28 space-y-6 border-t border-biscuit/60 pt-12"
    >
      <h2 id="questions-title" className="font-display text-3xl font-semibold">
        {q.title}
      </h2>
      <div className="grid gap-8 md:grid-cols-3">
        <div className="space-y-4">
          {items.length === 0 ? (
            <p className="text-cocoa/80">{q.none}</p>
          ) : null}
          <WithStore>
            <QuestionForm slug={slug} />
          </WithStore>
        </div>
        {items.length > 0 ? (
          <dl className="divide-y divide-biscuit/60 md:col-span-2">
            {items.map((x) => (
              <div key={x.id} className="space-y-2 py-4 first:pt-0">
                <dt className="font-medium">{x.question}</dt>
                <dd className="space-y-1">
                  <p className="whitespace-pre-line text-cocoa/90">
                    <span className="sr-only">{q.answer}: </span>
                    {x.answer}
                  </p>
                  <p className="text-sm text-cocoa/60">
                    {x.askedBy
                      ? q.askedBy.replace("{name}", x.askedBy)
                      : q.fromShop}
                  </p>
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </section>
  );
}
