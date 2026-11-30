import { CallOutcomeForm } from "@/components/aircall/call-outcome-form";
import type { AircallCall } from "@/hooks/use-aircall";
import {
  decideAircallCall,
  matchAircallRecords,
} from "@/services/aircall/aircall-service";
import { formatPhoneNumber } from "@dashboard/shared";
import { Button } from "@dashboard/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogFormBody,
  DialogFormFooter,
  DialogFormHeader,
} from "@dashboard/ui/components/dialog";
import { Spinner } from "@dashboard/ui/components/spinner";
import { useQuery } from "@tanstack/react-query";
import { PhoneCall } from "lucide-react";

type CallOutcomeDialogProps = {
  call: AircallCall;
  onDone: () => void;
};

// Every call on a record is logged, so the prompt only closes through an explicit choice.
export const CallOutcomeDialog = ({ call, onDone }: CallOutcomeDialogProps) => {
  const matchQuery = useQuery({
    queryKey: ["aircall-match", call.phone],
    queryFn: () => matchAircallRecords(call.phone),
  });

  const matches = matchQuery.data ?? [];
  const candidates =
    call.recordId && !matches.some((match) => match.id === call.recordId)
      ? [
          {
            id: call.recordId,
            recordName: "The record you called from",
            moduleLabel: null,
          },
          ...matches,
        ]
      : matches;

  return (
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
          description={`Call with ${formatPhoneNumber(call.phone) || call.phone}`}
        />
        {matchQuery.isPending ? (
          <DialogFormBody className="flex justify-center">
            <Spinner />
          </DialogFormBody>
        ) : candidates.length === 0 ? (
          <>
            <DialogFormBody>
              <p className="text-sm text-muted-foreground">
                No record has this phone number, so the call is not logged and
                its recording is not saved.
              </p>
            </DialogFormBody>
            <DialogFormFooter>
              <Button onClick={onDone}>Close</Button>
            </DialogFormFooter>
          </>
        ) : (
          <CallOutcomeForm
            logCall={(values) => decideAircallCall(call.callId, values)}
            candidates={candidates}
            defaultRecordId={call.recordId ?? (candidates.length === 1 ? candidates[0].id : "")}
            onDone={onDone}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
