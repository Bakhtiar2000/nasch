import { WithStore } from "@/components/store-provider";
import { AuthCard } from "@/components/auth/auth-card";
import { AcceptInviteForm } from "@/components/auth/accept-invite-form";
import { t } from "@/lib/messages";

export default async function Page() {
  return (
    <AuthCard title={t.invite.title}>
      <WithStore>
        <AcceptInviteForm />
      </WithStore>
    </AuthCard>
  );
}
