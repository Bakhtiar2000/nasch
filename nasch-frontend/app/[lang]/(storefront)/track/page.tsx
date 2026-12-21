import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { OrderPanel } from "@/components/cart/order-panel";
import { WithStore } from "@/components/store-provider";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/track">): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: isLocale(lang) ? getMessages(lang).order.trackTitle : undefined,
    robots: { index: false },
  };
}

export default async function Page({ params }: PageProps<"/[lang]/track">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <main>
      <WithStore>
        <OrderPanel />
      </WithStore>
    </main>
  );
}
