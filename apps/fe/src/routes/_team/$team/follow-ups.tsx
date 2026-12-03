import { createFileRoute, redirect } from "@tanstack/react-router";

// Follow-ups moved into a History tab; old bookmarks land there.
export const Route = createFileRoute("/_team/$team/follow-ups")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$team/history",
      params: { team: params.team },
      search: { tab: "follow-ups" },
      replace: true,
    });
  },
});
