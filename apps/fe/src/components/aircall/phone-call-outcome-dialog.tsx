import { CallOutcomeForm } from "@/components/aircall/call-outcome-form";
import {
  decideAircallPhoneCall,
  type AircallPendingPhoneCall,
} from "@/services/aircall/aircall-service";
import { formatPhoneNumber } from "@dashboard/shared";
import {
  Dialog,
  DialogContent,
  DialogFormHeader,
} from "@dashboard/ui/components/dialog";
import { PhoneCall } from "lucide-react";

type PhoneCallOutcomeDialogProps = {
  call: AircallPendingPhoneCall;
  onDone: () => void;
};

// Open while the agent talks in the Aircall app, so it is waiting when they come back.
export const PhoneCallOutcomeDialog = ({
  call,
  onDone,
}: PhoneCallOutcomeDialogProps) => (
  <Dialog open>
    <DialogContent
      variant="shell"
      className="sm:max-w-lg"
      showCloseButton={false}
      onEscapeKeyDown={(event) => event.preventDefault()}
      onInteractOutside={(event) => event.preventDefault()}
    >
      <DialogFormHeader
        icon={<PhoneCall />}
        title="Log this call"
        description={`Calling ${formatPhoneNumber(call.phone) || call.phone} in the Aircall app. Answer this after you hang up.`}
      />
      <CallOutcomeForm
        logCall={(values) => decideAircallPhoneCall(call.id, values.consent)}
        candidates={[
          { id: call.recordId, recordName: call.recordName, moduleLabel: null },
        ]}
        defaultRecordId={call.recordId}
        onDone={onDone}
      />
    </DialogContent>
  </Dialog>
);
