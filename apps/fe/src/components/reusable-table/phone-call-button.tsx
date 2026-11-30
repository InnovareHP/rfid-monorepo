import { useAircall } from "@/hooks/use-aircall";
import { Button } from "@dashboard/ui/components/button";
import { Phone } from "lucide-react";

// Renders only when the member has an Aircall dialer; the click must not open the cell editor.
export const PhoneCallButton = ({
  phone,
  recordId,
}: {
  phone: string;
  recordId: string;
}) => {
  const aircall = useAircall();
  if (!aircall || !phone) return null;

  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-7 shrink-0"
      aria-label="Call with Aircall"
      onClick={(event) => {
        event.stopPropagation();
        aircall.dial(phone, recordId);
      }}
    >
      <Phone className="size-3.5" />
    </Button>
  );
};
