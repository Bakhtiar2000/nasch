import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RuntimeOnly } from "@/components/runtime-only";
import { getCollections } from "@/lib/catalogue/server";
import { isLocale, localePath, type Locale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { localeAlternates } from "@/lib/seo";

async function List({ lang }: { lang: Locale }) {
  const cols = await getCollections(lang).catch(() => []);
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cols.map((c) => (
        <li key={c.slug}>
          <Link
            href={localePath(lang, `/collection/${c.slug}`)}
            className="block rounded-lg border border-biscuit p-6 hover:bg-biscuit/20"
          >
            <h2 className="font-display text-2xl font-semibold">{c.name}</h2>
            {c.description ? (
              <p className="mt-1 text-sm text-cocoa/80">{c.description}</p>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/collections">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return {
    title: getMessages(lang).home.collections,
    alternates: localeAlternates("/collections", lang),
  };
}

async function Content({ params }: PageProps<"/[lang]/collections">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {getMessages(lang).home.collections}
      </h1>
      <Suspense fallback={null}>
        <RuntimeOnly>
          <List lang={lang} />
        </RuntimeOnly>
      </Suspense>
    </main>
  );
}

export default function Page(props: PageProps<"/[lang]/collections">) {
  return (
    <Suspense fallback={null}>
      <Content {...props} />
    </Suspense>
  );
}
