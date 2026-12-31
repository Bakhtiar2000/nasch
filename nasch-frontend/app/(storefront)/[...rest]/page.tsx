import { Suspense } from "react";
import type { Metadata } from "next";
import { ContentArticle } from "@/components/content/article";
import { redirectOrNotFound } from "@/lib/content/redirect";
import { getPage } from "@/lib/content/server";
import { canonical, noindexRobots, ogImages } from "@/lib/seo";

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** A content page lives at /<slug>; anything else may be a redirect, or a 404. */
export async function generateMetadata({
  params,
}: PageProps<"/[...rest]">): Promise<Metadata> {
  const { rest } = await params;
  if (rest.length !== 1) return {};
  const p = await getPage(decode(rest[0]).toLowerCase());
  if (!p) return {};
  return {
    title: p.title,
    description: p.summary ?? undefined,
    alternates: canonical(`/${p.slug}`),
    ...noindexRobots(p.noindex),
    openGraph: {
      title: p.title,
      description: p.summary ?? undefined,
      images: ogImages(p.coverUrl),
    },
  };
}

async function Content({ params }: PageProps<"/[...rest]">) {
  const { rest } = await params;
  const segments = rest.map(decode);
  if (segments.length === 1) {
    const p = await getPage(segments[0].toLowerCase());
    if (p) return <ContentArticle content={p} />;
  }
  return redirectOrNotFound(`/${segments.join("/")}`);
}

export default function Page(props: PageProps<"/[...rest]">) {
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
