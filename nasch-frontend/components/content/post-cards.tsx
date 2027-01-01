import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductImage } from "@/components/catalogue/product-image";
import { formatDhakaDate } from "@/lib/format";
import type { ContentCard } from "@/lib/content/types";
import { cn } from "@/lib/utils";
import { t } from "@/lib/messages";

/** A post without a cover still gets a picture: a warm cocoa plate with its initial. */
function Cover({ post, className }: { post: ContentCard; className: string }) {
  return post.coverUrl ? (
    <ProductImage
      src={post.coverUrl}
      alt=""
      sizes="(min-width: 1024px) 40vw, 100vw"
      className={cn(
        "transition-transform duration-700 ease-soft group-hover:scale-[1.04]",
        className,
      )}
    />
  ) : (
    <div
      aria-hidden
      className={cn(
        "flex items-center justify-center bg-cocoa bg-[radial-gradient(ellipse_at_70%_20%,color-mix(in_oklab,var(--brand-caramel)_40%,transparent),transparent_65%)] font-display text-7xl italic text-gold/80 transition-transform duration-700 ease-soft group-hover:scale-[1.04]",
        className,
      )}
    >
      {post.title.slice(0, 1)}
    </div>
  );
}

/** The newest post, large: the journal page's lead story. */
export function LeadPost({ post }: { post: ContentCard }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group reveal grid overflow-hidden rounded-3xl border border-biscuit/50 bg-ivory shadow-soft transition-shadow duration-500 hover:shadow-lift md:grid-cols-[1.25fr_1fr]"
    >
      <div className="overflow-hidden">
        <Cover
          post={post}
          className="aspect-[16/10] h-full w-full md:aspect-auto md:min-h-80"
        />
      </div>
      <div className="flex flex-col justify-center gap-4 p-8 lg:p-12">
        <time dateTime={post.publishedAt} className="eyebrow text-burgundy">
          {formatDhakaDate(post.publishedAt)}
        </time>
        <h2 className="text-balance font-display text-4xl font-semibold leading-tight">
          {post.title}
        </h2>
        {post.summary ? (
          <p className="leading-relaxed text-cocoa/80">{post.summary}</p>
        ) : null}
        <span className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-burgundy">
          <span className="link-draw">{t.blog.readMore}</span>
          <ArrowRight
            aria-hidden
            className="size-4 transition-transform duration-300 group-hover:translate-x-1"
          />
        </span>
      </div>
    </Link>
  );
}

/** Blog posts as cards: on the journal page and the homepage. */
export function PostCards({
  posts,
  carousel,
}: {
  posts: ContentCard[];
  /** On a phone, a sideways swipe instead of a tall stack (the homepage). */
  carousel?: boolean;
}) {
  return (
    <ul
      className={cn(
        "sm:grid-cols-2 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-3",
        carousel ? "snap-row" : "grid gap-y-12",
      )}
    >
      {posts.map((p) => (
        // A reveal would follow the carousel's own scrolling, not the page's.
        <li
          key={p.slug}
          data-guide-card
          className={carousel ? undefined : "reveal"}
        >
          <Link href={`/blog/${p.slug}`} className="group block">
            <div className="overflow-hidden rounded-3xl shadow-soft ring-1 ring-biscuit/40">
              <Cover post={p} className="aspect-[3/2]" />
            </div>
            <time
              dateTime={p.publishedAt}
              className="eyebrow mt-5 block text-burgundy"
            >
              {formatDhakaDate(p.publishedAt)}
            </time>
            <h3 className="mt-2 font-display text-2xl font-semibold leading-snug">
              <span className="link-draw">{p.title}</span>
            </h3>
            {p.summary ? (
              <p className="mt-2 line-clamp-3 leading-relaxed text-cocoa/80">
                {p.summary}
              </p>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
