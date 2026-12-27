import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { siteConfig } from "@/site.config";
import { redirectOrNotFound } from "@/lib/content/redirect";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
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
      <nav
        aria-label={t.shop.breadcrumb}
        className="mb-3 text-sm text-cocoa/70"
      >
        <Link href="/shop" className="hover:underline">
          {t.shop.all}
        </Link>
        {category.breadcrumb.map((b) => (
          <span key={b.slug}>
            {" / "}
            <Link href={`/category/${b.slug}`} className="hover:underline">
              {b.name}
            </Link>
          </span>
        ))}
      </nav>
      <h1 className="font-display text-4xl font-semibold">{category.name}</h1>
      {category.description ? (
        <p className="mt-2 max-w-2xl text-cocoa/80">{category.description}</p>
      ) : null}
      {category.children.length ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {category.children.map((c) => (
            <li key={c.slug}>
              <Link
                className="rounded-full border border-biscuit px-3 py-1 text-sm hover:bg-biscuit/30"
                href={`/category/${c.slug}`}
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-8">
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
