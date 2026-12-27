import { SiteHeader } from "@/components/site-header";
import { AdminGate } from "@/components/admin/admin-gate";
import { AdminShell } from "@/components/admin/admin-shell";
import { WithStore } from "@/components/store-provider";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <WithStore
      fallback={
        <div className="h-16 border-b border-biscuit bg-ivory md:h-[4.5rem]" />
      }
    >
      <SiteHeader />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 print:max-w-none print:p-0">
        <AdminGate>
          <AdminShell>{children}</AdminShell>
        </AdminGate>
      </div>
    </WithStore>
  );
}
