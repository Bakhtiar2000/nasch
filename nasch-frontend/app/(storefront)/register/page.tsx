import { WithStore } from "@/components/store-provider";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { t } from "@/lib/messages";

export default async function Page() {
  return (
    <AuthCard title={t.register.title}>
      <WithStore>
        <RegisterForm />
      </WithStore>
    </AuthCard>
  );
}
