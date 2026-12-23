import { TrackOnView } from "@/components/analytics";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CheckoutForm } from "@/components/cart/checkout-form";
import { WithStore } from "@/components/store-provider";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/checkout">): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: isLocale(lang) ? getMessages(lang).checkout.title : undefined,
    robots: { index: false },
  };
}

export default async function Page({ params }: PageProps<"/[lang]/checkout">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {getMessages(lang).checkout.title}
      </h1>
      <TrackOnView name="begin_checkout" locale={lang} />
      <WithStore>
        <CheckoutForm />
      </WithStore>
    </main>
  );
}
