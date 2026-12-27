import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { PageHeader } from "@/components/page-header";
import { canonical } from "@/lib/seo";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.shop.all,
    alternates: canonical("/shop"),
  };
}

async function Content({ searchParams }: PageProps<"/shop">) {
  return (
    <main>
      <TrackOnView name="view_item_list" listName="shop" />
      <PageHeader
        eyebrow={t.tagline}
        title={t.shop.all}
        text={t.home.heroText}
      />
      <Listing basePath="/shop" scope={{}} searchParams={searchParams} />
    </main>
  );
}

export default function Page(props: PageProps<"/shop">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
