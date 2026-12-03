import HistoryReportPage from "@/components/history-report/history-report-page";
import type { HistoryTab } from "@/components/history-report/history-tabs";
import { PageHeader } from "@/components/page-header";
import {
  SegmentedTabsList,
  SegmentedTabsTrigger,
} from "@/components/segmented-tabs";
import { FollowUpPage } from "@/components/follow-up/follow-up-page";
import { SentEmailsPage } from "@/components/sent-emails/sent-emails-page";
import { can } from "@/lib/permissions";
import { Tabs, TabsContent } from "@dashboard/ui/components/tabs";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import type { Member } from "better-auth/plugins/organization";

export function HistoryPage({ tab }: { tab?: HistoryTab }) {
  const navigate = useNavigate();
  const { memberData } = useRouteContext({ from: "/_team" }) as {
    memberData: Member | null;
  };

  // Liaisons read sent emails but not record history, so each tab keeps its own gate.
  const tabs = [
    ...(can(memberData?.role, { report: ["read"] })
      ? [{ value: "changes" as const, label: "Record Changes" }]
      : []),
    ...(can(memberData?.role, { log: ["read"] })
      ? [
          { value: "emails" as const, label: "Sent Emails" },
          { value: "follow-ups" as const, label: "Follow-ups" },
        ]
      : []),
  ];
  const activeTab = tabs.find((t) => t.value === tab)?.value ?? tabs[0]?.value;

  return (
    <div className="page-style">
      <PageHeader
        title="History"
        description="Record changes, sent emails and upcoming follow-ups in one place."
      />

      <Tabs
        value={activeTab}
        onValueChange={(value) =>
          navigate({
            to: ".",
            search: { tab: value as HistoryTab },
            replace: true,
          })
        }
        className="space-y-6"
      >
        {tabs.length > 1 && (
          <SegmentedTabsList>
            {tabs.map((t) => (
              <SegmentedTabsTrigger key={t.value} value={t.value}>
                {t.label}
              </SegmentedTabsTrigger>
            ))}
          </SegmentedTabsList>
        )}

        <TabsContent value="changes" className="mt-0">
          <HistoryReportPage />
        </TabsContent>
        <TabsContent value="emails" className="mt-0">
          <SentEmailsPage />
        </TabsContent>
        <TabsContent value="follow-ups" className="mt-0">
          <FollowUpPage />
        </TabsContent>
      </Tabs>
    </div>
  );
}
