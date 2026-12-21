import { WithStore } from "@/components/store-provider";
import { notFound } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { AcceptInviteForm } from "@/components/auth/accept-invite-form";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export default async function Page({
  params,
}: PageProps<"/[lang]/admin/accept-invite">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <AuthCard title={getMessages(lang).invite.title}>
      <WithStore>
        <AcceptInviteForm />
      </WithStore>
    </AuthCard>
  );
}
