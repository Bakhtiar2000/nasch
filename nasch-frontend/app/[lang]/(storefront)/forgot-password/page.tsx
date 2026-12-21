import { WithStore } from "@/components/store-provider";
import { notFound } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotForm } from "@/components/auth/forgot-form";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export default async function Page({
  params,
}: PageProps<"/[lang]/forgot-password">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <AuthCard title={getMessages(lang).forgot.title}>
      <WithStore>
        <ForgotForm />
      </WithStore>
    </AuthCard>
  );
}
