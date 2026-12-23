import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { UnsubscribePanel } from "@/components/newsletter";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export const metadata: Metadata = { robots: { index: false } };

async function Content({
  params,
  searchParams,
}: PageProps<"/[lang]/newsletter/unsubscribe">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { e, t } = await searchParams;
  const email =
    typeof e === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) &&
    e.length <= 254
      ? e
      : null;
  const token =
    typeof t === "string" && /^[A-Za-z0-9_-]{10,60}$/.test(t) ? t : null;
  return (
    <>
      <h1 className="mb-6 font-display text-4xl font-semibold">
        {getMessages(lang).newsletter.unsubscribeTitle}
      </h1>
      <UnsubscribePanel email={email} token={token} />
    </>
  );
}

export default function Page(
  props: PageProps<"/[lang]/newsletter/unsubscribe">,
) {
  return (
    <main>
      <Suspense fallback={<p role="status">…</p>}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}
