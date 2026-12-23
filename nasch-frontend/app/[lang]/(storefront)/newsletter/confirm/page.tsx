import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ConfirmSubscription } from "@/components/newsletter";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export const metadata: Metadata = { robots: { index: false } };

async function Content({
  params,
  searchParams,
}: PageProps<"/[lang]/newsletter/confirm">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { t } = await searchParams;
  const token =
    typeof t === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(t) ? t : null;
  return (
    <>
      <h1 className="mb-6 font-display text-4xl font-semibold">
        {getMessages(lang).newsletter.confirmTitle}
      </h1>
      <ConfirmSubscription token={token} />
    </>
  );
}

export default function Page(props: PageProps<"/[lang]/newsletter/confirm">) {
  return (
    <main>
      <Suspense fallback={<p role="status">…</p>}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}
