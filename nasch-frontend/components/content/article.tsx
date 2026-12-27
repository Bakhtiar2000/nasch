import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ContentBlocks } from "@/components/content/blocks";
import { ProductImage } from "@/components/catalogue/product-image";
import { formatDhakaDate } from "@/lib/format";
import type { PublicContent } from "@/lib/content/types";
import { jsonLdScript } from "@/lib/seo";
import { t } from "@/lib/messages";

/** A page or post as visitors read it, with FAQ structured data when it has questions. */
export function ContentArticle({ content: c }: { content: PublicContent }) {
  const faqs = c.blocks.filter((b) => b.type === "faq");
  const post = c.kind === "POST";
  return (
    <main className="mx-auto max-w-3xl">
      <article>
        <header className="stagger mb-10 space-y-4 text-center">
          {post ? (
            <Link
              href="/blog"
              className="group inline-flex min-h-11 items-center gap-2 text-sm font-medium text-burgundy"
              style={{ "--i": 0 } as React.CSSProperties}
            >
              <ArrowLeft
                aria-hidden
                className="size-4 transition-transform duration-300 group-hover:-translate-x-1"
              />
              <span className="link-draw">{t.blog.back}</span>
            </Link>
          ) : null}
          {post ? (
            <p
              className="eyebrow text-burgundy"
              style={{ "--i": 0 } as React.CSSProperties}
            >
              <time dateTime={c.publishedAt}>
                {formatDhakaDate(c.publishedAt)}
              </time>
            </p>
          ) : null}
          <h1
            className="text-balance font-display text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl"
            style={{ "--i": 0 } as React.CSSProperties}
          >
            {c.title}
          </h1>
          {c.summary ? (
            <p
              className="mx-auto max-w-2xl text-xl leading-relaxed text-cocoa/80"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              {c.summary}
            </p>
          ) : null}
          <div
            aria-hidden
            className="mx-auto flex items-center justify-center gap-3 pt-2 text-caramel"
          >
            <span className="h-px w-12 bg-caramel/60" />✦
            <span className="h-px w-12 bg-caramel/60" />
          </div>
        </header>
        {post && c.coverUrl ? (
          <ProductImage
            src={c.coverUrl}
            alt=""
            load="lcp"
            sizes="(min-width: 768px) 768px, 100vw"
            className="mb-12 aspect-[16/9] rounded-3xl shadow-soft"
          />
        ) : null}
        <div className="text-[1.05rem] leading-relaxed">
          <ContentBlocks blocks={c.blocks} />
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
