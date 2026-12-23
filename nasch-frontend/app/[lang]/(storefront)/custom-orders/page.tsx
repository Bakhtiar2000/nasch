import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { InquiryForm } from "@/components/inquiry-form";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/custom-orders">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const q = getMessages(lang).inquiry;
  return {
    title: q.title,
    description: q.intro,
    alternates: localeAlternates("/custom-orders", lang),
  };
}

export default async function Page({
  params,
}: PageProps<"/[lang]/custom-orders">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const q = getMessages(lang).inquiry;
  return (
    <main className="space-y-6">
      <h1 className="font-display text-4xl font-semibold">{q.title}</h1>
      <p className="max-w-2xl text-cocoa/80">{q.intro}</p>
      <InquiryForm />
    </main>
  );
}
