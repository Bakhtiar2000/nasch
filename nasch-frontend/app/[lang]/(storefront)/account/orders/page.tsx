import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MyOrders } from "@/components/cart/my-orders";
import { WithStore } from "@/components/store-provider";
import Link from "next/link";
import { isLocale, localePath } from "@/lib/i18n";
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
      <p className="mt-8 text-sm">
        <Link
          className="text-burgundy underline"
          href={localePath(lang, "/account/preferences")}
        >
          {getMessages(lang).newsletter.preferences}
        </Link>
      </p>
    </main>
  );
}
