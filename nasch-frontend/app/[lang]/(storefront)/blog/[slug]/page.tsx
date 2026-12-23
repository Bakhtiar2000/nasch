import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ContentArticle } from "@/components/content/article";
import { redirectOrNotFound } from "@/lib/content/redirect";
import { getPost } from "@/lib/content/server";
import { isLocale } from "@/lib/i18n";
import { localeAlternates, ogImages } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/blog/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const p = await getPost(slug, lang);
  if (!p) return {};
  return {
    title: p.title,
    description: p.summary ?? undefined,
    alternates: localeAlternates(`/blog/${p.slug}`, lang),
    openGraph: {
      type: "article",
      title: p.title,
      description: p.summary ?? undefined,
      publishedTime: p.publishedAt,
      images: ogImages(p.coverUrl),
    },
  };
}

async function Content({ params }: PageProps<"/[lang]/blog/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const p = await getPost(slug, lang);
  if (!p) return redirectOrNotFound(lang, `/blog/${slug}`);
  return <ContentArticle content={p} locale={lang} />;
}

export default function Page(props: PageProps<"/[lang]/blog/[slug]">) {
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
