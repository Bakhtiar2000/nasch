import { getMessages } from "@/lib/messages";
import { isLocale } from "@/lib/i18n";
import { notFound } from "next/navigation";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getMessages(lang);
  return (
    <main className="py-16 text-center">
      <h1 className="font-display text-5xl font-semibold text-cocoa">
        {t.brand}
      </h1>
      <p className="mt-2 text-xl text-burgundy">{t.tagline}</p>
      <p className="mt-8 text-cocoa/80">{t.home.soon}</p>
    </main>
  );
}
