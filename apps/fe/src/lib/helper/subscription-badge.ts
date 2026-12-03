import { formatCapitalize } from "@dashboard/shared";

// Stripe's own status, toned by what it means for the organization: past_due is
// a retry in progress, not a closed account, and must not read like one.
const STATUS_VARIANT: Record<
  string,
  "success" | "info" | "warning" | "destructive"
> = {
  active: "success",
  trialing: "info",
  past_due: "warning",
  unpaid: "destructive",
  canceled: "destructive",
  paused: "destructive",
};

export const subscriptionBadgeVariant = (status: string | null | undefined) =>
  STATUS_VARIANT[status ?? ""] ?? "secondary";

// A trial reads as the days it has left, not Stripe's "trialing".
export const subscriptionStatusLabel = (
  status: string | null | undefined,
  trialDaysLeft: number | null
) => {
  if (trialDaysLeft === null) return formatCapitalize(status ?? "none");
  if (trialDaysLeft === 0) return "Trial ends today";
  return `${trialDaysLeft} ${trialDaysLeft === 1 ? "day" : "days"} left`;
};
