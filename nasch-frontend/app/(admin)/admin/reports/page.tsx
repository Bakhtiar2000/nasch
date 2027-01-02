import { CocoReport } from "@/components/admin/coco-report";
import { DeliveryReport } from "@/components/admin/delivery-report";
import { ProductInterest } from "@/components/admin/product-interest";
import { ReportsDesk } from "@/components/admin/reports-desk";
import { VisitorsReport } from "@/components/admin/visitors-report";
import { WebVitalsReport } from "@/components/admin/web-vitals-report";
import { Tabs } from "@/components/ui/tabs";

/** One report per tab; a report loads when its tab is first opened. */
export default function Page() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Reports</h1>
      <Tabs
        label="Reports"
        tabs={[
          { id: "sales", label: "Sales", content: <ReportsDesk /> },
          {
            id: "interest",
            label: "Product interest",
            content: <ProductInterest />,
          },
          { id: "visitors", label: "Visitors", content: <VisitorsReport /> },
          { id: "delivery", label: "Delivery", content: <DeliveryReport /> },
          { id: "speed", label: "Page speed", content: <WebVitalsReport /> },
          { id: "coco", label: "Coco", content: <CocoReport /> },
        ]}
      />
    </div>
  );
}
