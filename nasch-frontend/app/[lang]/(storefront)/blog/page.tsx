import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PostCards } from "@/components/content/post-cards";
import { getPosts } from "@/lib/content/server";
import { isLocale, localePath } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/blog">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return {
    title: getMessages(lang).blog.title,
    alternates: localeAlternates("/blog", lang),
  };
}

async function Content({ params, searchParams }: PageProps<"/[lang]/blog">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getMessages(lang).blog;
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw > 1 && raw < 500 ? raw : 1;
  const r = await getPosts(lang, page).catch(() => null);
  return (
    <main className="space-y-8">
      <h1 className="font-display text-4xl font-semibold">{t.title}</h1>
      {!r || r.posts.length === 0 ? (
        <p className="text-cocoa/80">{t.empty}</p>
      ) : (
        <>
          <PostCards posts={r.posts} locale={lang} />
          {r.totalPages > 1 ? (
            <nav aria-label={t.pages} className="flex gap-4 text-sm">
              {page > 1 ? (
                <Link
                  className="text-burgundy hover:underline"
                  href={`${localePath(lang, "/blog")}${page > 2 ? `?page=${page - 1}` : ""}`}
                >
                  {t.newer}
                </Link>
              ) : null}
              {page < r.totalPages ? (
                <Link
                  className="text-burgundy hover:underline"
                  href={`${localePath(lang, "/blog")}?page=${page + 1}`}
                >
                  {t.older}
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </main>
  );
}

export default function Page(props: PageProps<"/[lang]/blog">) {
  return (
    <Suspense
      fallback={
        <div aria-hidden className="h-96 animate-pulse rounded-lg bg-biscuit/30" />
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
