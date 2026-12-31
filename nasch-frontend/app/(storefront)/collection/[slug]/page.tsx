import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import { redirectOrNotFound } from "@/lib/content/redirect";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { PageHeader } from "@/components/page-header";
import { getCollection } from "@/lib/catalogue/server";
import { discountLabel, formatDhakaDateTime } from "@/lib/format";
import { canonical, noindexRobots } from "@/lib/seo";
import { t } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/collection/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCollection(slug);
  return c
    ? {
        title: c.name,
        description: c.description ?? undefined,
        alternates: canonical(`/collection/${slug}`),
        ...noindexRobots(c.noindex),
      }
    : {};
}

async function Content({
  params,
  searchParams,
}: PageProps<"/collection/[slug]">) {
  const { slug } = await params;
  const c = await getCollection(slug);
  if (!c) return redirectOrNotFound(`/collection/${slug}`);
  return (
    <main>
      <TrackOnView name="view_item_list" listName={`collection:${slug}`} />
      <PageHeader
        eyebrow={t.home.collections}
        title={c.name}
        text={c.description}
        image={c.imageUrl}
        pageKey="collections"
        crumbs={[
          { label: t.home.collections, href: "/collections" },
          { label: c.name, href: `/collection/${slug}` },
        ]}
      >
        {c.campaign ? (
          <p className="mt-6 inline-block animate-pop-in rounded-full bg-burgundy px-5 py-2 font-medium text-ivory shadow-soft">
            {t.shop.campaign
              .replace(
                "{discount}",
                discountLabel(
                  c.campaign.discountType,
                  c.campaign.discountValue,
                ),
              )
              .replace("{when}", formatDhakaDateTime(c.campaign.endsAt))}
          </p>
        ) : null}
      </PageHeader>
      <div>
        <Listing
          basePath={`/collection/${slug}`}
          scope={{ collection: slug }}
          searchParams={searchParams}
        />
      </div>
    </main>
  );
}

export default function Page(props: PageProps<"/collection/[slug]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
