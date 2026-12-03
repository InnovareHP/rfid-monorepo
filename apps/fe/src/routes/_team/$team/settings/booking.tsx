import { BookingSettingsPage } from "@/components/booking/booking-settings-page";
import { EntitledRoute } from "@/lib/helper/helper";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_team/$team/settings/booking")({
  beforeLoad: (context) => EntitledRoute(context, "scheduling"),
  component: RouteComponent,
});

function RouteComponent() {
  return <BookingSettingsPage />;
}
