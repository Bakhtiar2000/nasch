import { Suspense } from "react";
import type { Metadata } from "next";
import { SocialIcon, SocialLinks } from "@/components/brand/social-icons";
import { InquiryForm } from "@/components/inquiry-form";
import { PageHeader } from "@/components/page-header";
import { RuntimeOnly } from "@/components/runtime-only";
import { canonical } from "@/lib/seo";
import { t } from "@/lib/messages";
import { getSocialLinks, getWhatsApp } from "@/lib/settings/server";
import { whatsAppUrl } from "@/lib/social";

export async function generateMetadata(): Promise<Metadata> {
  const q = t.inquiry;
  return {
    title: q.title,
    description: q.intro,
    alternates: canonical("/custom-orders"),
  };
}

/** Other ways to reach the kitchen (D-77), when staff set any. */
async function ElseReachUs() {
  const [links, chat] = await Promise.all([getSocialLinks(), getWhatsApp()]);
  if (!links.length && !chat) return null;
  return (
    <aside
      aria-label={t.social.title}
      className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-3xl border border-biscuit/60 bg-ivory px-6 py-5 shadow-soft"
    >
      <span className="font-display text-xl font-semibold italic">
        {t.social.title}
      </span>
      <SocialLinks links={links} />
      {chat ? (
        <a
          href={whatsAppUrl(chat)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-fx inline-flex h-11 items-center gap-2 rounded-full bg-whatsapp px-5 text-sm font-medium text-ivory shadow-soft transition-transform duration-300 ease-soft hover:-translate-y-0.5 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-whatsapp sm:ms-auto"
        >
          <SocialIcon network="whatsapp" className="size-5" />
          {t.social.chat}
        </a>
      ) : null}
    </aside>
  );
}

export default async function Page() {
  const q = t.inquiry;
  return (
    <main>
      <PageHeader
        title={q.title}
        text={q.intro}
        crumbs={[{ label: q.nav, href: "/custom-orders" }]}
        pageKey="custom-orders"
      />
      <InquiryForm />
      <Suspense fallback={null}>
        <RuntimeOnly>
          <ElseReachUs />
        </RuntimeOnly>
      </Suspense>
    </main>
  );
}
