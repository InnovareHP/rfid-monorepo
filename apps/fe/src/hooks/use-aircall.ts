import * as React from "react";

export interface AircallDialer {
  dial: (phone: string) => void;
}

// Null when the org has no Aircall connection or the member is not linked.
export const AircallContext = React.createContext<AircallDialer | null>(null);

export const useAircall = () => React.useContext(AircallContext);
