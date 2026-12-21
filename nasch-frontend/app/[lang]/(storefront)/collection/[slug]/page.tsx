import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { getCollection } from "@/lib/catalogue/server";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/collection/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const c = await getCollection(slug, lang);
  return c ? { title: c.name, description: c.description ?? undefined } : {};
}

async function Content({
  params,
  searchParams,
}: PageProps<"/[lang]/collection/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const c = await getCollection(slug, lang);
  if (!c) notFound();
  return (
    <main>
      <h1 className="font-display text-4xl font-semibold">{c.name}</h1>
      {c.description ? (
        <p className="mt-2 max-w-2xl text-cocoa/80">{c.description}</p>
      ) : null}
      <div className="mt-8">
        <Listing
          basePath={`/collection/${slug}`}
          scope={{ collection: slug }}
          locale={lang}
          searchParams={searchParams}
        />
      </div>
    </main>
  );
}

export default function Page(props: PageProps<"/[lang]/collection/[slug]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
