import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CategoryNav } from "@/components/catalogue/category-nav";
import { RuntimeOnly } from "@/components/runtime-only";
import { SiteHeader } from "@/components/site-header";
import { WithStore } from "@/components/store-provider";
import { isLocale } from "@/lib/i18n";

async function Nav({ params }: Pick<LayoutProps<"/[lang]">, "params">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <RuntimeOnly>
      <CategoryNav locale={lang} />
    </RuntimeOnly>
  );
}

export default function StorefrontLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  return (
    <>
      <WithStore
        fallback={<div className="h-16 border-b border-biscuit bg-ivory" />}
      >
        <SiteHeader />
      </WithStore>
      <Suspense fallback={null}>
        <Nav params={params} />
      </Suspense>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        {children}
      </div>
    </>
  );
}
