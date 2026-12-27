import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { siteConfig } from "@/site.config";
import { redirectOrNotFound } from "@/lib/content/redirect";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { PageHeader } from "@/components/page-header";
import { getCategory } from "@/lib/catalogue/server";
import { canonical } from "@/lib/seo";
import { t } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (!siteConfig.catalogue.categories) return {};
  const c = await getCategory(slug);
  return c
    ? {
        title: c.name,
        description: c.description ?? undefined,
        alternates: canonical(`/category/${slug}`),
      }
    : {};
}

async function Content({
  params,
  searchParams,
}: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  // One category at launch (site.config.ts): its address shows the whole shop.
  if (!siteConfig.catalogue.categories) redirect("/shop");
  const category = await getCategory(slug);
  if (!category) return redirectOrNotFound(`/category/${slug}`);
  return (
    <main>
      <TrackOnView name="view_item_list" listName={`category:${slug}`} />
      <PageHeader
        title={category.name}
        text={category.description}
        image={category.imageUrl}
        pageKey="shop"
        crumbs={[
          { label: t.shop.all, href: "/shop" },
          ...category.breadcrumb.map((b) => ({
            label: b.name,
            href: `/category/${b.slug}`,
          })),
        ]}
      >
        {category.children.length ? (
          <ul className="mt-6 flex flex-wrap gap-2">
            {category.children.map((c, i) => (
              <li
                key={c.slug}
                className="crumb"
                style={{ "--i": i } as React.CSSProperties}
              >
                <Link
                  className="inline-flex rounded-full border border-ivory/30 px-3.5 py-1.5 text-sm text-ivory transition-[background-color,color,transform] duration-300 ease-soft hover:-translate-y-0.5 hover:bg-ivory hover:text-cocoa"
                  href={`/category/${c.slug}`}
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </PageHeader>
      <div>
        <Listing
          basePath={`/category/${slug}`}
          scope={{ category: slug }}
          searchParams={searchParams}
        />
      </div>
    </main>
  );
}

export default function Page(props: PageProps<"/category/[slug]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
