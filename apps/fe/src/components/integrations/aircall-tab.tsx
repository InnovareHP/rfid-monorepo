import { AircallConnectCard } from "@/components/integrations/aircall-connect-card";
import { AircallMemberLinks } from "@/components/integrations/aircall-member-links";
import { getAircallStatus } from "@/services/aircall/aircall-service";
import { isOrgAdmin } from "@dashboard/shared";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import type { Member } from "better-auth/plugins/organization";

export const AircallTab = () => {
  const { memberData } = useRouteContext({ from: "/_team" }) as {
    memberData: Member | null;
  };
  const canManage = isOrgAdmin(memberData?.role);
  const statusQuery = useQuery({
    queryKey: ["aircall-status"],
    queryFn: getAircallStatus,
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <AircallConnectCard status={statusQuery.data} canManage={canManage} />
      </div>
      {statusQuery.data?.connected && canManage && <AircallMemberLinks />}
    </div>
  );
};
