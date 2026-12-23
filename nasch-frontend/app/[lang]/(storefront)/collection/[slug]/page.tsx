import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { redirectOrNotFound } from "@/lib/content/redirect";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { getCollection } from "@/lib/catalogue/server";
import { discountLabel, formatDhakaDateTime } from "@/lib/format";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/collection/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const c = await getCollection(slug, lang);
  return c
    ? {
        title: c.name,
        description: c.description ?? undefined,
        alternates: localeAlternates(`/collection/${slug}`, lang),
      }
    : {};
}

async function Content({
  params,
  searchParams,
}: PageProps<"/[lang]/collection/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const c = await getCollection(slug, lang);
  if (!c) return redirectOrNotFound(lang, `/collection/${slug}`);
  const t = getMessages(lang);
  return (
    <main>
      <TrackOnView
        name="view_item_list"
        listName={`collection:${slug}`}
        locale={lang}
      />
      <h1 className="font-display text-4xl font-semibold">{c.name}</h1>
      {c.description ? (
        <p className="mt-2 max-w-2xl text-cocoa/80">{c.description}</p>
      ) : null}
      {c.campaign ? (
        <p className="mt-4 inline-block rounded-md bg-burgundy px-4 py-2 font-medium text-ivory">
          {t.shop.campaign
            .replace(
              "{discount}",
              discountLabel(
                c.campaign.discountType,
                c.campaign.discountValue,
                lang,
              ),
            )
            .replace("{when}", formatDhakaDateTime(c.campaign.endsAt, lang))}
        </p>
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
