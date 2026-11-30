import { AircallPanel } from "@/components/aircall/aircall-panel";
import { CallOutcomeDialog } from "@/components/aircall/call-outcome-dialog";
import { PhoneCallOutcomeDialog } from "@/components/aircall/phone-call-outcome-dialog";
import { AircallContext, type AircallCall } from "@/hooks/use-aircall";
import { getApiErrorMessage } from "@/lib/helper/helper";
import {
  getAircallMe,
  getPendingAircallPhoneCalls,
  startAircallPhoneCall,
} from "@/services/aircall/aircall-service";
import { toE164 } from "@dashboard/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type AircallWorkspace from "aircall-everywhere";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

const PENDING_KEY = ["aircall-pending-phone-calls"];

// Aircall's web app runs on desktop Chrome only, so touch devices call through the Aircall mobile app.
const usesAircallApp =
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(pointer: coarse)").matches;

// Gives every module table a dial() once the org is connected and the member is linked.
export const AircallProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [endedCalls, setEndedCalls] = useState<AircallCall[]>([]);
  const workspaceRef = useRef<AircallWorkspace | null>(null);
  const callsRef = useRef(new Map<number, AircallCall>());
  const lastDialRef = useRef<{ phone: string; recordId: string } | null>(null);

  const meQuery = useQuery({
    queryKey: ["aircall-me"],
    queryFn: getAircallMe,
    staleTime: 1000 * 60 * 5,
  });
  const enabled = Boolean(
    meQuery.data?.connected && meQuery.data.aircallUserId !== null
  );

  // Refetched on focus, so the prompt is there when the agent returns from the Aircall app.
  const pendingQuery = useQuery({
    queryKey: PENDING_KEY,
    queryFn: getPendingAircallPhoneCalls,
    enabled: enabled && usesAircallApp,
  });

  const { mutate: startPhoneCall } = useMutation({
    mutationFn: startAircallPhoneCall,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PENDING_KEY });
      toast.success("Calling through the Aircall app");
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Aircall could not start the call")),
  });

  const dial = useCallback(
    (phone: string, recordId?: string) => {
      const number = toE164(phone);
      if (!number) {
        toast.error("This is not a dialable phone number");
        return;
      }
      if (usesAircallApp) {
        if (recordId) startPhoneCall({ recordId, phone: number });
        return;
      }
      setOpen(true);
      if (!loggedIn || !workspaceRef.current) {
        toast.info("Sign in to Aircall in the dialer, then call again");
        return;
      }
      lastDialRef.current = recordId ? { phone: number, recordId } : null;
      workspaceRef.current.send(
        "dial_number",
        { phone_number: number },
        (success, error) => {
          if (success) return;
          toast.error(
            error?.code === "in_call"
              ? "Finish the current call first"
              : (error?.message ?? "Aircall could not dial this number")
          );
        }
      );
    },
    [loggedIn, startPhoneCall]
  );

  // An outbound call placed from a record's phone cell is tied to that record.
  const onCallStarted = useCallback((callId: number, phone: string) => {
    const lastDial = lastDialRef.current;
    const recordId =
      lastDial && lastDial.phone === toE164(phone) ? lastDial.recordId : null;
    if (recordId) lastDialRef.current = null;
    callsRef.current.set(callId, { callId, phone, recordId });
  }, []);

  const onCallEnded = useCallback((callId: number) => {
    const call = callsRef.current.get(callId);
    if (!call) return;
    callsRef.current.delete(callId);
    setEndedCalls((queue) => [...queue, call]);
  }, []);

  const value = useMemo(() => (enabled ? { dial } : null), [enabled, dial]);
  const endedCall = endedCalls[0];
  const pendingCall = pendingQuery.data?.[0];

  return (
    <AircallContext.Provider value={value}>
      {children}
      {enabled && !usesAircallApp && (
        <AircallPanel
          open={open}
          onOpenChange={setOpen}
          onLoginChange={setLoggedIn}
          onCallStarted={onCallStarted}
          onCallEnded={onCallEnded}
          workspaceRef={workspaceRef}
        />
      )}
      {endedCall && (
        <CallOutcomeDialog
          key={endedCall.callId}
          call={endedCall}
          onDone={() => setEndedCalls((queue) => queue.slice(1))}
        />
      )}
      {!endedCall && pendingCall && (
        <PhoneCallOutcomeDialog
          key={pendingCall.id}
          call={pendingCall}
          onDone={() => queryClient.invalidateQueries({ queryKey: PENDING_KEY })}
        />
      )}
    </AircallContext.Provider>
  );
};
