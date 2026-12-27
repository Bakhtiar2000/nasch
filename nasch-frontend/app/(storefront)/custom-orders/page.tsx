import type { Metadata } from "next";
import { InquiryForm } from "@/components/inquiry-form";
import { canonical } from "@/lib/seo";
import { t } from "@/lib/messages";

export async function generateMetadata(): Promise<Metadata> {
  const q = t.inquiry;
  return {
    title: q.title,
    description: q.intro,
    alternates: canonical("/custom-orders"),
  };
}

export default async function Page() {
  const q = t.inquiry;
  return (
    <main className="space-y-6">
      <h1 className="font-display text-4xl font-semibold">{q.title}</h1>
      <p className="max-w-2xl text-cocoa/80">{q.intro}</p>
      <InquiryForm />
    </main>
  );
}
