import {
  setOrganizationFeatureFlag,
  type AdminOrganizationDetail,
} from "@/services/admin/admin-service";
import {
  ORG_FEATURE_FLAG_LABELS,
  ORG_FEATURE_FLAGS,
  type OrgFeatureFlag,
} from "@dashboard/shared";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@dashboard/ui/components/card";
import { Switch } from "@dashboard/ui/components/switch";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Flag } from "lucide-react";
import { toast } from "sonner";

// Limited features stay off until switched on here, whatever the plan.
export function OrganizationFeatureFlagsCard({
  org,
}: {
  org: AdminOrganizationDetail;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["admin-organization", org.id];

  const toggle = useMutation({
    mutationFn: ({ flag, enabled }: { flag: OrgFeatureFlag; enabled: boolean }) =>
      setOrganizationFeatureFlag(org.id, flag, enabled),
    onMutate: async ({ flag, enabled }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous =
        queryClient.getQueryData<AdminOrganizationDetail>(queryKey);
      queryClient.setQueryData<AdminOrganizationDetail>(queryKey, (data) =>
        data && {
          ...data,
          featureFlags: enabled
            ? [...data.featureFlags.filter((f) => f !== flag), flag]
            : data.featureFlags.filter((f) => f !== flag),
        }
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      queryClient.setQueryData(queryKey, context?.previous);
      toast.error("Failed to update the feature flag");
    },
    onSuccess: (_data, { flag, enabled }) => {
      queryClient.invalidateQueries({ queryKey });
      toast.success(
        `${ORG_FEATURE_FLAG_LABELS[flag]} ${enabled ? "enabled" : "disabled"}`
      );
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Flag className="text-muted-foreground h-5 w-5" />
          Feature flags
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {ORG_FEATURE_FLAGS.map((flag) => (
          <label
            key={flag}
            htmlFor={`flag-${flag}`}
            className="flex cursor-pointer items-center justify-between gap-4"
          >
            <span className="text-sm font-medium">
              {ORG_FEATURE_FLAG_LABELS[flag]}
            </span>
            <Switch
              id={`flag-${flag}`}
              checked={org.featureFlags.includes(flag)}
              onCheckedChange={(enabled) => toggle.mutate({ flag, enabled })}
              disabled={toggle.isPending}
            />
          </label>
        ))}
      </CardContent>
    </Card>
  );
}
