import { Suspense } from "react";
import type { Metadata } from "next";
import { UnsubscribePanel } from "@/components/newsletter";
import { t } from "@/lib/messages";
import { Loading } from "@/components/ui/loading";

export const metadata: Metadata = { robots: { index: false } };

async function Content({ searchParams }: PageProps<"/newsletter/unsubscribe">) {
  const { e, t: raw } = await searchParams;
  const email =
    typeof e === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) &&
    e.length <= 254
      ? e
      : null;
  const token =
    typeof raw === "string" && /^[A-Za-z0-9_-]{10,60}$/.test(raw) ? raw : null;
  return (
    <>
      <h1 className="mb-6 font-display text-4xl font-semibold">
        {t.newsletter.unsubscribeTitle}
      </h1>
      <UnsubscribePanel email={email} token={token} />
    </>
  );
}

export default function Page(props: PageProps<"/newsletter/unsubscribe">) {
  return (
    <main>
      <Suspense fallback={<Loading />}>
        <Content {...props} />
      </Suspense>
    </main>
  );
}
