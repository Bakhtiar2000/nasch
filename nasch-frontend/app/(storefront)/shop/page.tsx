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
    <>
      <TrackOnView name="view_item_list" listName="shop" />
      <Listing basePath="/shop" scope={{}} searchParams={searchParams} />
    </>
  );
}

export default function Page(props: PageProps<"/shop">) {
  return (
    <main>
      <PageHeader
        eyebrow={t.tagline}
        title={t.shop.all}
        text={t.home.heroText}
        crumbs={[{ label: t.shop.all, href: "/shop" }]}
        pageKey="shop"
      />
      <Suspense fallback={<ListSkeleton />}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}
