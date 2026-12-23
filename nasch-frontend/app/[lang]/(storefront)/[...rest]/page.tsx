import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ContentArticle } from "@/components/content/article";
import { redirectOrNotFound } from "@/lib/content/redirect";
import { getPage } from "@/lib/content/server";
import { isLocale } from "@/lib/i18n";
import { localeAlternates, ogImages } from "@/lib/seo";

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
}: PageProps<"/[lang]/[...rest]">): Promise<Metadata> {
  const { lang, rest } = await params;
  if (!isLocale(lang) || rest.length !== 1) return {};
  const p = await getPage(decode(rest[0]).toLowerCase(), lang);
  if (!p) return {};
  return {
    title: p.title,
    description: p.summary ?? undefined,
    alternates: localeAlternates(`/${p.slug}`, lang),
    openGraph: {
      title: p.title,
      description: p.summary ?? undefined,
      images: ogImages(p.coverUrl),
    },
  };
}

async function Content({ params }: PageProps<"/[lang]/[...rest]">) {
  const { lang, rest } = await params;
  if (!isLocale(lang)) notFound();
  const segments = rest.map(decode);
  if (segments.length === 1) {
    const p = await getPage(segments[0].toLowerCase(), lang);
    if (p) return <ContentArticle content={p} locale={lang} />;
  }
  return redirectOrNotFound(lang, `/${segments.join("/")}`);
}

export default function Page(props: PageProps<"/[lang]/[...rest]">) {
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
