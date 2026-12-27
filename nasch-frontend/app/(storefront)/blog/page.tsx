import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { LeadPost, PostCards } from "@/components/content/post-cards";
import { PageHeader } from "@/components/page-header";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getPosts } from "@/lib/content/server";
import { canonical } from "@/lib/seo";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.blog.title,
    alternates: canonical("/blog"),
  };
}

async function Content({ searchParams }: PageProps<"/blog">) {
  const b = t.blog;
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw > 1 && raw < 500 ? raw : 1;
  const r = await getPosts(page).catch(() => null);
  return (
    <>
      {!r || r.posts.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-biscuit p-12 text-center text-cocoa/80">
          {b.empty}
        </p>
      ) : (
        <div className="space-y-16">
          {page === 1 ? (
            <>
              <LeadPost post={r.posts[0]} />
              {r.posts.length > 1 ? (
                <PostCards posts={r.posts.slice(1)} />
              ) : null}
            </>
          ) : (
            <PostCards posts={r.posts} />
          )}
          {r.totalPages > 1 ? (
            <nav
              aria-label={b.pages}
              className="flex justify-between gap-4 border-t border-biscuit/60 pt-8 text-sm font-medium"
            >
              {page > 1 ? (
                <Link
                  className="group inline-flex items-center gap-2 text-burgundy"
                  href={`/blog${page > 2 ? `?page=${page - 1}` : ""}`}
                >
                  <ArrowLeft
                    aria-hidden
                    className="size-4 transition-transform duration-300 group-hover:-translate-x-1"
                  />
                  <span className="link-draw">{b.newer}</span>
                </Link>
              ) : (
                <span />
              )}
              {page < r.totalPages ? (
                <Link
                  className="group inline-flex items-center gap-2 text-burgundy"
                  href={`/blog?page=${page + 1}`}
                >
                  <span className="link-draw">{b.older}</span>
                  <ArrowRight
                    aria-hidden
                    className="size-4 transition-transform duration-300 group-hover:translate-x-1"
                  />
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>
      )}
    </>
  );
}

export default function Page(props: PageProps<"/blog">) {
  return (
    <main>
      <PageHeader
        eyebrow={t.home.journalEyebrow}
        title={t.blog.title}
        text={t.blog.intro}
        crumbs={[{ label: t.blog.title, href: "/blog" }]}
        pageKey="blog"
      />
      <Suspense
        fallback={<div aria-hidden className="shimmer h-96 rounded-3xl" />}
      >
        <Content {...props} />
      </Suspense>
    </main>
  );
}
