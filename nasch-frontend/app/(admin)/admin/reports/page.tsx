import { DeliveryReport } from "@/components/admin/delivery-report";
import { ReportsDesk } from "@/components/admin/reports-desk";
import { WebVitalsReport } from "@/components/admin/web-vitals-report";

export default function Page() {
  return (
    <div className="space-y-12">
      <ReportsDesk />
      <DeliveryReport />
      <WebVitalsReport />
    </div>
  );
}
