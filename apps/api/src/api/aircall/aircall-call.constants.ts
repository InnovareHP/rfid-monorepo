// Shown on the call activity so the agent can see what happened to the recording.
export const RECORDING_NOTES = {
  CALLING:
    "Calling through the Aircall app. Log the call in Refidly after you hang up.",
  GRANTED:
    "Saving the recording from Aircall. It appears here in a minute or two.",
  SAVED: "Recording saved.",
  UNAVAILABLE:
    "No recording: the call was not answered or recording is off on this line.",
  DECLINED: "Caller declined recording. It was deleted from Aircall.",
  SKIPPED: "Recording not saved.",
  FAILED: "The recording could not be retrieved from Aircall.",
} as const;

export const CONSENT_AUDIT_ACTIONS = {
  GRANTED: "call.consent_granted",
  DECLINED: "call.consent_declined",
  SKIPPED: "call.consent_skipped",
} as const;

// Retries are for real errors (Aircall or S3 down); waiting for a call to finish is a delay, not an attempt.
export const PROCESS_JOB_OPTIONS = {
  attempts: 8,
  backoff: { type: "exponential", delay: 30_000 },
  // Aircall finalizes a call about 30s after hang-up, so the first check waits that long.
  delay: 30_000,
};

// How long a logged call may wait for Aircall to finish it and publish its recording.
export const MAX_WAIT_MS = 2 * 60 * 60 * 1000;

// How long after hang-up a phone-started call waits for the agent to answer the prompt.
export const DECISION_WAIT_MS = 15 * 60 * 1000;

export interface CallProcessJob {
  callLogId: string;
  checks?: number;
}
