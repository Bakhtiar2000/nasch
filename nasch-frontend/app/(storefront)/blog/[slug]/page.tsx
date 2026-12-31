import { Suspense } from "react";
import type { Metadata } from "next";
import { ContentArticle } from "@/components/content/article";
import { redirectOrNotFound } from "@/lib/content/redirect";
import { getPost } from "@/lib/content/server";
import { canonical, noindexRobots, ogImages } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getPost(slug);
  if (!p) return {};
  return {
    title: p.title,
    description: p.summary ?? undefined,
    alternates: canonical(`/blog/${p.slug}`),
    ...noindexRobots(p.noindex),
    openGraph: {
      type: "article",
      title: p.title,
      description: p.summary ?? undefined,
      publishedTime: p.publishedAt,
      images: ogImages(p.coverUrl),
    },
  };
}

async function Content({ params }: PageProps<"/blog/[slug]">) {
  const { slug } = await params;
  const p = await getPost(slug);
  if (!p) return redirectOrNotFound(`/blog/${slug}`);
  return <ContentArticle content={p} />;
}

export default function Page(props: PageProps<"/blog/[slug]">) {
  return (
    <Suspense
      fallback={
        <div
          aria-hidden
          className="h-96 animate-pulse rounded-lg bg-biscuit/30"
        />
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
