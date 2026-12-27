import { WithStore } from "@/components/store-provider";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { t } from "@/lib/messages";

export default async function Page() {
  return (
    <AuthCard title={t.login.title}>
      <WithStore>
        <LoginForm />
      </WithStore>
    </AuthCard>
  );
}
