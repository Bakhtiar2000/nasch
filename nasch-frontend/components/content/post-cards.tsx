import Link from "next/link";
import { ProductImage } from "@/components/catalogue/product-image";
import { formatDhakaDate } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import type { ContentCard } from "@/lib/content/types";

/** Blog posts as cards: on the journal page and the homepage. */
export function PostCards({
  posts,
  locale,
}: {
  posts: ContentCard[];
  locale: Locale;
}) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <li key={p.slug}>
          <Link
            href={localePath(locale, `/blog/${p.slug}`)}
            className="group block space-y-2"
          >
            {p.coverUrl ? (
              <ProductImage
                src={p.coverUrl}
                alt=""
                className="aspect-[3/2] rounded-lg"
              />
            ) : null}
            <time dateTime={p.publishedAt} className="block text-sm text-cocoa/70">
              {formatDhakaDate(p.publishedAt, locale)}
            </time>
            <h3 className="font-display text-2xl font-semibold group-hover:underline">
              {p.title}
            </h3>
            {p.summary ? <p className="text-cocoa/80">{p.summary}</p> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
