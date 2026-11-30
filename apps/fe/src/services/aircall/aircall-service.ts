import { axiosClient } from "@/lib/axios-client";

export interface AircallStatus {
  enabled: boolean;
  connected: boolean;
  apiIdLast4: string | null;
}

export interface AircallLine {
  id: number;
  name: string;
  digits: string;
  recording: boolean;
}

export interface AircallAccountUser {
  id: number;
  name: string;
  email: string;
  numbers: AircallLine[];
}

export interface AircallMember {
  id: string;
  name: string;
  email: string;
  aircallUserId: number | null;
}

export interface AircallUsers {
  aircallUsers: AircallAccountUser[];
  members: AircallMember[];
}

export const getAircallStatus = async () => {
  const response = await axiosClient.get("/api/aircall/integration");
  return response.data as AircallStatus;
};

export const connectAircall = async (data: {
  apiId: string;
  apiToken: string;
}) => {
  const response = await axiosClient.put("/api/aircall/integration", data);
  return response.data as AircallStatus;
};

export const disconnectAircall = async () => {
  const response = await axiosClient.delete("/api/aircall/integration");
  return response.data as { connected: false };
};

export const getAircallUsers = async () => {
  const response = await axiosClient.get("/api/aircall/users");
  return response.data as AircallUsers;
};

export const linkAircallUser = async (data: {
  userId: string;
  aircallUserId: number | null;
}) => {
  const response = await axiosClient.put("/api/aircall/links", data);
  return response.data as { userId: string; aircallUserId: number | null };
};

export interface AircallMe {
  enabled: boolean;
  connected: boolean;
  aircallUserId: number | null;
}

export const getAircallMe = async () => {
  const response = await axiosClient.get("/api/aircall/me");
  return response.data as AircallMe;
};

export interface AircallRecordMatch {
  id: string;
  recordName: string;
  moduleLabel: string | null;
}

export type CallConsent = "GRANTED" | "DECLINED";

export const matchAircallRecords = async (phone: string) => {
  const response = await axiosClient.get("/api/aircall/match", {
    params: { phone },
  });
  return response.data as AircallRecordMatch[];
};

export const decideAircallCall = async (
  callId: number,
  data: { recordId: string; consent: CallConsent | null }
) => {
  const response = await axiosClient.post(`/api/aircall/calls/${callId}`, data);
  return response.data as { id: string; status: "PENDING" };
};

export interface AircallPendingPhoneCall {
  id: string;
  phone: string;
  recordId: string;
  recordName: string;
}

export const startAircallPhoneCall = async (data: {
  recordId: string;
  phone: string;
}) => {
  const response = await axiosClient.post("/api/aircall/phone-calls", data);
  return response.data as { id: string };
};

export const getPendingAircallPhoneCalls = async () => {
  const response = await axiosClient.get("/api/aircall/phone-calls/pending");
  return response.data as AircallPendingPhoneCall[];
};

export const decideAircallPhoneCall = async (
  callLogId: string,
  consent: CallConsent | null
) => {
  const response = await axiosClient.post(
    `/api/aircall/phone-calls/${callLogId}/decision`,
    { consent }
  );
  return response.data as { id: string; status: "PENDING" };
};
