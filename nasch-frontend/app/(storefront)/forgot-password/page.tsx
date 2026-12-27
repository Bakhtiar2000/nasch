import { WithStore } from "@/components/store-provider";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotForm } from "@/components/auth/forgot-form";
import { t } from "@/lib/messages";

export default async function Page() {
  return (
    <AuthCard title={t.forgot.title}>
      <WithStore>
        <ForgotForm />
      </WithStore>
    </AuthCard>
  );
}
