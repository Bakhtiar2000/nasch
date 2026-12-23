import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export const metadata: Metadata = { robots: { index: false, follow: true } };

async function Content({ params, searchParams }: PageProps<"/[lang]/search">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getMessages(lang);
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim();
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {q ? `${t.shop.searchResults} “${q}”` : t.shop.search}
      </h1>
      {q ? (
        <TrackOnView name="search" searchTerm={q.slice(0, 100)} locale={lang} />
      ) : null}
      <Listing
        basePath="/search"
        scope={{}}
        locale={lang}
        searchParams={Promise.resolve(sp)}
      />
    </main>
  );
}

export default function Page(props: PageProps<"/[lang]/search">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
