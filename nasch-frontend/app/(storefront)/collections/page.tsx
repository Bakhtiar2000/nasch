import type { Metadata } from "next";
import { Suspense } from "react";
import { RuntimeOnly } from "@/components/runtime-only";
import { getCollections } from "@/lib/catalogue/server";
import { CollectionCards } from "@/components/catalogue/collection-cards";
import { PageHeader } from "@/components/page-header";
import { canonical } from "@/lib/seo";
import { t } from "@/lib/messages";

async function List() {
  const cols = await getCollections().catch(() => []);
  return <CollectionCards collections={cols} headingLevel={2} />;
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: t.home.collections,
    alternates: canonical("/collections"),
  };
}

export default function Page() {
  return (
    <main>
      <PageHeader
        eyebrow={t.home.collectionsEyebrow}
        title={t.home.collections}
        crumbs={[{ label: t.home.collections, href: "/collections" }]}
        pageKey="collections"
      />
      <Suspense fallback={null}>
        <RuntimeOnly>
          <List />
        </RuntimeOnly>
      </Suspense>
    </main>
  );
}
