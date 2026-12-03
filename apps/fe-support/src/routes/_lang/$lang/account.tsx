import { DASHBOARD_URL } from "@/lib/contant";
import { createFileRoute, redirect } from "@tanstack/react-router";

// Profile settings live in the portal, so the support account page hands off there.
export const Route = createFileRoute("/_lang/$lang/account")({
  beforeLoad: ({ context }) => {
    const { session } = context as {
      session?: { activeOrganizationId?: string | null } | null;
    };
    const orgId = session?.activeOrganizationId;
    throw redirect({
      href: orgId
        ? `${DASHBOARD_URL}/${orgId}/profile`
        : `${DASHBOARD_URL}/login`,
      reloadDocument: true,
    });
  },
});
