import { createFileRoute, redirect } from "@tanstack/react-router";

// Sent Emails moved into a History tab; old bookmarks land there.
export const Route = createFileRoute("/_team/$team/sent-emails")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$team/history",
      params: { team: params.team },
      search: { tab: "emails" },
      replace: true,
    });
  },
});
