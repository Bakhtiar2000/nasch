import { WithStore } from "@/components/store-provider";
import { notFound } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { isLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/messages";

export default async function Page({ params }: PageProps<"/[lang]/register">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <AuthCard title={getMessages(lang).register.title}>
      <WithStore>
        <RegisterForm />
      </WithStore>
    </AuthCard>
  );
}
