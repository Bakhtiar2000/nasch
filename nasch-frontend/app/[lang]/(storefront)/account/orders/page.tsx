import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MyOrders } from "@/components/cart/my-orders";
import { WithStore } from "@/components/store-provider";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/account/orders">): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: isLocale(lang) ? getMessages(lang).order.myOrders : undefined,
    robots: { index: false },
  };
}

export default async function Page({
  params,
}: PageProps<"/[lang]/account/orders">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {getMessages(lang).order.myOrders}
      </h1>
      <WithStore>
        <MyOrders />
      </WithStore>
    </main>
  );
}
