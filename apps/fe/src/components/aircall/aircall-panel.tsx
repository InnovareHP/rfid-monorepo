import { Button } from "@dashboard/ui/components/button";
import { cn } from "@dashboard/ui/lib/utils";
import AircallWorkspace from "aircall-everywhere";
import { Phone, X } from "lucide-react";
import { useEffect, type RefObject } from "react";

const WORKSPACE_ID = "aircall-workspace";

type AircallPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoginChange: (loggedIn: boolean) => void;
  onCallStarted: (callId: number, phone: string) => void;
  onCallEnded: (callId: number) => void;
  workspaceRef: RefObject<AircallWorkspace | null>;
};

// Aircall's own Workspace in an iframe; kept mounted while hidden so a call survives navigation.
export const AircallPanel = ({
  open,
  onOpenChange,
  onLoginChange,
  onCallStarted,
  onCallEnded,
  workspaceRef,
}: AircallPanelProps) => {
  useEffect(() => {
    // The SDK has no teardown, so an instance is only replaced once its iframe is gone.
    const iframe = document.querySelector(`#${WORKSPACE_ID} iframe`);
    if (workspaceRef.current && iframe) return;
    const workspace = new AircallWorkspace({
      domToLoadWorkspace: `#${WORKSPACE_ID}`,
      size: "auto",
      debug: false,
      onLogin: () => onLoginChange(true),
      onLogout: () => onLoginChange(false),
    });
    workspace.on("incoming_call", ({ call_id, from }) => {
      onOpenChange(true);
      onCallStarted(call_id, from);
    });
    workspace.on("outgoing_call", ({ call_id, to }) =>
      onCallStarted(call_id, to)
    );
    workspace.on("call_ended", ({ call_id }) => onCallEnded(call_id));
    workspaceRef.current = workspace;
  }, [workspaceRef, onLoginChange, onOpenChange, onCallStarted, onCallEnded]);

  return (
    <>
      <div
        className={cn(
          "fixed right-4 bottom-20 z-40 h-[666px] max-h-[calc(100dvh-6rem)] w-[376px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border bg-background shadow-lg",
          !open && "invisible"
        )}
      >
        <div id={WORKSPACE_ID} className="size-full" />
      </div>
      <Button
        size="icon"
        className="fixed right-4 bottom-4 z-40 size-12 rounded-full shadow-lg"
        aria-label={open ? "Hide Aircall dialer" : "Show Aircall dialer"}
        onClick={() => onOpenChange(!open)}
      >
        {open ? <X className="size-5" /> : <Phone className="size-5" />}
      </Button>
    </>
  );
};
