import { CustomerContentTabs } from "@/components/admin/questions-desk";
import { ReviewsDesk } from "@/components/admin/reviews-desk";

export default function Page() {
  return (
    <div className="space-y-6">
      <CustomerContentTabs current="reviews" />
      <ReviewsDesk />
    </div>
  );
}
