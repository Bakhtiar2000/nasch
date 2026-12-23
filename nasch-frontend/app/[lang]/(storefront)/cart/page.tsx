import { TrackOnView } from "@/components/analytics";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { WithStore } from "@/components/store-provider";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/cart">): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: isLocale(lang) ? getMessages(lang).cart.title : undefined,
    robots: { index: false },
  };
}

export default async function Page({ params }: PageProps<"/[lang]/cart">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {getMessages(lang).cart.title}
      </h1>
      <TrackOnView name="view_cart" locale={lang} />
      <WithStore>
        <CartView />
      </WithStore>
    </main>
  );
}
