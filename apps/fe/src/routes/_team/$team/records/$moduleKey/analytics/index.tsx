import ModuleAnalyticsPage from "@/components/custom-analytics/module/module-analytics-page";
import { EntitledRoute } from "@/lib/helper/helper";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute(
  "/_team/$team/records/$moduleKey/analytics/"
)({
  beforeLoad: (context) => EntitledRoute(context, "advanced_analytics"),
  component: ModuleAnalyticsPage,
  errorComponent: () => (
    <div className="page-style">
      <p className="text-destructive">Analytics could not be loaded.</p>
    </div>
  ),
});
