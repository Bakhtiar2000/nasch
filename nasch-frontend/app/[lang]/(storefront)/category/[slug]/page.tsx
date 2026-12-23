import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { redirectOrNotFound } from "@/lib/content/redirect";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { getCategory } from "@/lib/catalogue/server";
import { isLocale, localePath } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/category/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const c = await getCategory(slug, lang);
  return c
    ? {
        title: c.name,
        description: c.description ?? undefined,
        alternates: localeAlternates(`/category/${slug}`, lang),
      }
    : {};
}

async function Content({
  params,
  searchParams,
}: PageProps<"/[lang]/category/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const category = await getCategory(slug, lang);
  if (!category) return redirectOrNotFound(lang, `/category/${slug}`);
  const t = getMessages(lang);
  return (
    <main>
      <TrackOnView
        name="view_item_list"
        listName={`category:${slug}`}
        locale={lang}
      />
      <nav
        aria-label={t.shop.breadcrumb}
        className="mb-3 text-sm text-cocoa/70"
      >
        <Link href={localePath(lang, "/shop")} className="hover:underline">
          {t.shop.all}
        </Link>
        {category.breadcrumb.map((b) => (
          <span key={b.slug}>
            {" / "}
            <Link
              href={localePath(lang, `/category/${b.slug}`)}
              className="hover:underline"
            >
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
                href={localePath(lang, `/category/${c.slug}`)}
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
          locale={lang}
          searchParams={searchParams}
        />
      </div>
    </main>
  );
}

export default function Page(props: PageProps<"/[lang]/category/[slug]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
