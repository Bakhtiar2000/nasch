import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { PageHeader } from "@/components/page-header";
import { t } from "@/lib/messages";

export const metadata: Metadata = { robots: { index: false, follow: true } };

async function Content({ searchParams }: PageProps<"/search">) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim();
  return (
    <main>
      <PageHeader
        eyebrow={t.shop.search}
        title={q ? `${t.shop.searchResults} “${q}”` : t.shop.search}
        crumbs={[{ label: t.shop.search, href: "/search" }]}
        pageKey="search"
      />
      {q ? <TrackOnView name="search" searchTerm={q.slice(0, 100)} /> : null}
      <Listing
        basePath="/search"
        scope={{}}
        searchParams={Promise.resolve(sp)}
      />
    </main>
  );
}

export default function Page(props: PageProps<"/search">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
