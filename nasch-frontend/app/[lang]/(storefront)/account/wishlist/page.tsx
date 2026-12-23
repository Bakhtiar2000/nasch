import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MyWishlist } from "@/components/catalogue/my-wishlist";
import { WithStore } from "@/components/store-provider";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/account/wishlist">): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: isLocale(lang) ? getMessages(lang).saved.wishlist : undefined,
    robots: { index: false },
  };
}

export default async function Page({
  params,
}: PageProps<"/[lang]/account/wishlist">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <main>
      <h1 className="mb-8 font-display text-4xl font-semibold">
        {getMessages(lang).saved.wishlist}
      </h1>
      <WithStore>
        <MyWishlist />
      </WithStore>
    </main>
  );
}
