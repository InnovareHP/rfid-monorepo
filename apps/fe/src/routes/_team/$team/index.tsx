import {
  entitlementHasFeature,
  resolveEntitlement,
  type SubscriptionLike,
} from "@dashboard/shared";
import { createFileRoute, redirect } from "@tanstack/react-router";

// The organization root is the referral analytics page, which lives on the
// referral module's analytics route rather than under its own path. A plan
// without analytics lands on the referral list instead of a 403.
export const Route = createFileRoute("/_team/$team/")({
  beforeLoad: ({ params, context }) => {
    const { subscription } = context as {
      subscription: SubscriptionLike | null;
    };
    const hasAnalytics = entitlementHasFeature(
      resolveEntitlement(subscription),
      "advanced_analytics"
    );

    throw redirect({
      to: hasAnalytics
        ? "/$team/records/$moduleKey/analytics"
        : "/$team/records/$moduleKey",
      params: { team: params.team, moduleKey: "referral" },
      replace: true,
    });
  },
});
