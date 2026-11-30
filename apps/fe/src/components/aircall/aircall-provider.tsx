import { AircallPanel } from "@/components/aircall/aircall-panel";
import { AircallContext } from "@/hooks/use-aircall";
import { getAircallMe } from "@/services/aircall/aircall-service";
import { toE164 } from "@dashboard/shared";
import { useQuery } from "@tanstack/react-query";
import type AircallWorkspace from "aircall-everywhere";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

// Gives every module table a dial() once the org is connected and the member is linked.
export const AircallProvider = ({ children }: { children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const workspaceRef = useRef<AircallWorkspace | null>(null);

  const meQuery = useQuery({
    queryKey: ["aircall-me"],
    queryFn: getAircallMe,
    staleTime: 1000 * 60 * 5,
  });
  const enabled = Boolean(
    meQuery.data?.connected && meQuery.data.aircallUserId !== null
  );

  const dial = useCallback(
    (phone: string) => {
      const number = toE164(phone);
      if (!number) {
        toast.error("This is not a dialable phone number");
        return;
      }
      setOpen(true);
      if (!loggedIn || !workspaceRef.current) {
        toast.info("Sign in to Aircall in the dialer, then call again");
        return;
      }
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
    [loggedIn]
  );

  const value = useMemo(() => (enabled ? { dial } : null), [enabled, dial]);

  return (
    <AircallContext.Provider value={value}>
      {children}
      {enabled && (
        <AircallPanel
          open={open}
          onOpenChange={setOpen}
          onLoginChange={setLoggedIn}
          workspaceRef={workspaceRef}
        />
      )}
    </AircallContext.Provider>
  );
};
