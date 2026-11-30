import * as React from "react";

export interface AircallDialer {
  dial: (phone: string, recordId?: string) => void;
}

// A call the Workspace reported, kept until the agent answers the consent prompt.
export interface AircallCall {
  callId: number;
  phone: string;
  recordId: string | null;
}

// Null when the org has no Aircall connection or the member is not linked.
export const AircallContext = React.createContext<AircallDialer | null>(null);

export const useAircall = () => React.useContext(AircallContext);
