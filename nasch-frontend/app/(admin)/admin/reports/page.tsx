import { DeliveryReport } from "@/components/admin/delivery-report";
import { ReportsDesk } from "@/components/admin/reports-desk";
import { WebVitalsReport } from "@/components/admin/web-vitals-report";
import { Tabs } from "@/components/ui/tabs";

/** Three reports, one tab each; a report loads when its tab is first opened. */
export default function Page() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Reports</h1>
      <Tabs
        label="Reports"
        tabs={[
          { id: "sales", label: "Sales", content: <ReportsDesk /> },
          { id: "delivery", label: "Delivery", content: <DeliveryReport /> },
          { id: "speed", label: "Page speed", content: <WebVitalsReport /> },
        ]}
      />
    </div>
  );
}
