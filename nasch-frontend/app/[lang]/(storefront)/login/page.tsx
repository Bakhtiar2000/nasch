import { WithStore } from "@/components/store-provider";
import { notFound } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export default async function Page({ params }: PageProps<"/[lang]/login">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <AuthCard title={getMessages(lang).login.title}>
      <WithStore>
        <LoginForm />
      </WithStore>
    </AuthCard>
  );
}
