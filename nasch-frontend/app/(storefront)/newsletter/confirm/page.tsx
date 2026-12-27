import { Suspense } from "react";
import type { Metadata } from "next";
import { ConfirmSubscription } from "@/components/newsletter";
import { t } from "@/lib/messages";

export const metadata: Metadata = { robots: { index: false } };

async function Content({ searchParams }: PageProps<"/newsletter/confirm">) {
  const { t: raw } = await searchParams;
  const token =
    typeof raw === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(raw) ? raw : null;
  return (
    <>
      <h1 className="mb-6 font-display text-4xl font-semibold">
        {t.newsletter.confirmTitle}
      </h1>
      <ConfirmSubscription token={token} />
    </>
  );
}

export default function Page(props: PageProps<"/newsletter/confirm">) {
  return (
    <main>
      <Suspense fallback={<p role="status">…</p>}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}
