import { HistoryPage } from "@/components/history-report/history-page";
import {
  isHistoryTab,
  type HistoryTab,
} from "@/components/history-report/history-tabs";
import { AuthorizedRoute } from "@/lib/helper/helper";
import { can } from "@/lib/permissions";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_team/$team/history/")({
  validateSearch: (search: Record<string, unknown>): { tab?: HistoryTab } => ({
    tab: isHistoryTab(search.tab) ? search.tab : undefined,
  }),
  // Either tab's permission opens the page; the page hides the tab a role lacks.
  beforeLoad: async (context) =>
    can(
      (context.context.session as { memberRole?: string } | null)?.memberRole,
      { report: ["read"] }
    ) || AuthorizedRoute(context, { log: ["read"] }),
  component: RouteComponent,
  errorComponent: () => (
    <div className="page-style">
      <p className="text-destructive">History could not be loaded.</p>
    </div>
  ),
});

function RouteComponent() {
  const { tab } = Route.useSearch();
  return <HistoryPage tab={tab} />;
}
