// The package ships no types; this covers the v2 Workspace surface we use.
declare module "aircall-everywhere" {
  interface AircallLoginSettings {
    user: {
      email: string;
      first_name: string;
      last_name: string;
      company_name: string;
    };
  }

  interface AircallEvents {
    incoming_call: { from: string; to: string; call_id: number };
    call_end_ringtone: {
      answer_status: "answered" | "disconnected" | "refused";
      call_id: number;
    };
    outgoing_call: { from: string; to: string; call_id: number };
    outgoing_answered: { call_id: number };
    call_ended: { duration: number; call_id: number };
    comment_saved: { comment: string; call_id: number };
  }

  interface AircallSendError {
    code: string;
    message: string;
  }

  export default class AircallWorkspace {
    constructor(options: {
      domToLoadWorkspace: string;
      onLogin?: (settings: AircallLoginSettings) => void;
      onLogout?: () => void;
      size?: "big" | "small" | "auto";
      debug?: boolean;
    });
    on<E extends keyof AircallEvents>(
      event: E,
      callback: (payload: AircallEvents[E]) => void
    ): void;
    removeListener(event: keyof AircallEvents): boolean;
    send(
      event: "dial_number",
      payload: { phone_number: string },
      callback: (success: boolean, data: AircallSendError | undefined) => void
    ): void;
    isLoggedIn(callback: (loggedIn: boolean) => void): void;
  }
}
