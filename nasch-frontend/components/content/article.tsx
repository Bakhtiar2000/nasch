import { ContentBlocks } from "@/components/content/blocks";
import { formatDhakaDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import type { PublicContent } from "@/lib/content/types";
import { jsonLdScript } from "@/lib/seo";

/** A page or post as visitors read it, with FAQ structured data when it has questions. */
export function ContentArticle({
  content: c,
  locale,
}: {
  content: PublicContent;
  locale: Locale;
}) {
  const faqs = c.blocks.filter((b) => b.type === "faq");
  return (
    <main className="mx-auto max-w-3xl">
      <article>
        <header className="mb-8 space-y-3">
          <h1 className="font-display text-4xl font-semibold sm:text-5xl">
            {c.title}
          </h1>
          {c.kind === "POST" ? (
            <p className="text-sm text-cocoa/70">
              <time dateTime={c.publishedAt}>
                {formatDhakaDate(c.publishedAt, locale)}
              </time>
            </p>
          ) : null}
          {c.summary ? (
            <p className="text-lg text-cocoa/80">{c.summary}</p>
          ) : null}
        </header>
        <div lang={c.blocksLocale === locale ? undefined : c.blocksLocale}>
          <ContentBlocks blocks={c.blocks} locale={locale} />
        </div>
      </article>
      {faqs.length ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdScript({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: faqs.map((f) => ({
                "@type": "Question",
                name: f.question,
                acceptedAnswer: { "@type": "Answer", text: f.answer },
              })),
            }),
          }}
        />
      ) : null}
    </main>
  );
}
