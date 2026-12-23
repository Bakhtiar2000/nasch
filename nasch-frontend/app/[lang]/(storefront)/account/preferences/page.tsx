import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MarketingPreferences } from "@/components/newsletter";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/account/preferences">): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: isLocale(lang)
      ? getMessages(lang).newsletter.preferences
      : undefined,
    robots: { index: false },
  };
}

export default async function Page({
  params,
}: PageProps<"/[lang]/account/preferences">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {getMessages(lang).newsletter.preferences}
      </h1>
      <MarketingPreferences />
    </main>
  );
}
