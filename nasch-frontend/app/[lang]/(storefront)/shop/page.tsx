import { TrackOnView } from "@/components/analytics";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Listing } from "@/components/catalogue/listing";
import { ListSkeleton } from "@/components/catalogue/skeleton";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/shop">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return {
    title: getMessages(lang).shop.all,
    alternates: localeAlternates("/shop", lang),
  };
}

async function Content({ params, searchParams }: PageProps<"/[lang]/shop">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getMessages(lang);
  return (
    <main>
      <TrackOnView name="view_item_list" listName="shop" locale={lang} />
      <h1 className="mb-8 font-display text-4xl font-semibold">{t.shop.all}</h1>
      <Listing
        basePath="/shop"
        scope={{}}
        locale={lang}
        searchParams={searchParams}
      />
    </main>
  );
}

export default function Page(props: PageProps<"/[lang]/shop">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
