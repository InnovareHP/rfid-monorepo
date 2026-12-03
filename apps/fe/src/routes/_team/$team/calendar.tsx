import { CalendarPage } from "@/components/calendar/calendar-page";
import { EntitledRoute } from "@/lib/helper/helper";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_team/$team/calendar")({
  beforeLoad: (context) => EntitledRoute(context, "scheduling"),
  component: CalendarPage,
});
