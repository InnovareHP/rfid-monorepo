import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";

const BASE_URL = "https://api.aircall.io/v1";
const PER_PAGE = 50;

export interface AircallCredentials {
  apiId: string;
  apiToken: string;
}

export interface AircallUser {
  id: number;
  name: string;
  email: string;
}

export interface AircallNumber {
  id: number;
  name: string;
  digits: string;
  live_recording_activated: boolean;
  users?: AircallUser[];
}

export interface AircallCall {
  id: number;
  direction: "inbound" | "outbound";
  status: "initial" | "answered" | "done";
  started_at: number;
  answered_at: number | null;
  duration: number;
  // Aircall omits the field until the recording is published.
  recording?: string | null;
  raw_digits: string;
  user: { id: number } | null;
  number: { live_recording_activated: boolean } | null;
}

interface Page {
  meta: { next_page_link: string | null };
}

// Credentials are stored as one encrypted "apiId:apiToken" string on OrgIntegration.
export const serializeCredentials = ({ apiId, apiToken }: AircallCredentials) =>
  `${apiId}:${apiToken}`;

export const parseCredentials = (stored: string): AircallCredentials => {
  const separator = stored.indexOf(":");
  return {
    apiId: stored.slice(0, separator),
    apiToken: stored.slice(separator + 1),
  };
};

async function request<T>(
  credentials: AircallCredentials,
  path: string,
  method: "GET" | "POST" | "DELETE" = "GET",
  body?: object
): Promise<T> {
  const auth = Buffer.from(serializeCredentials(credentials)).toString(
    "base64"
  );
  // Pagination links are absolute; credentials only ever go to Aircall's own API.
  const url = path.startsWith("http") ? path : `${BASE_URL}${path}`;
  if (!url.startsWith(`${BASE_URL}/`)) {
    throw new BadGatewayException("Unexpected Aircall pagination link");
  }
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new BadRequestException("Invalid Aircall API ID or token");
  }
  if (res.status === 404) {
    throw new NotFoundException("Aircall resource not found");
  }
  // Start-call answers 405 when the agent is offline, busy or not on the line.
  if (res.status === 405) {
    throw new BadRequestException(
      "Aircall could not start the call. Open the Aircall app, set yourself available and try again."
    );
  }
  if (!res.ok) {
    throw new BadGatewayException(`Aircall request failed (${res.status})`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function listAll<K extends string, T>(
  credentials: AircallCredentials,
  path: string,
  key: K
): Promise<T[]> {
  const items: T[] = [];
  let next: string | null = `${path}?per_page=${PER_PAGE}`;
  while (next) {
    const page: Page & Record<K, T[]> = await request(credentials, next);
    items.push(...page[key]);
    next = page.meta.next_page_link;
  }
  return items;
}

export const pingAircall = (credentials: AircallCredentials) =>
  request<{ ping: string }>(credentials, "/ping");

export const listAircallUsers = (credentials: AircallCredentials) =>
  listAll<"users", AircallUser>(credentials, "/users", "users");

// The list endpoint omits each line's users, so every line is fetched once more.
export async function listAircallNumbers(credentials: AircallCredentials) {
  const numbers = await listAll<"numbers", AircallNumber>(
    credentials,
    "/numbers",
    "numbers"
  );
  return Promise.all(
    numbers.map(async (number) => {
      const detail = await request<{ number: AircallNumber }>(
        credentials,
        `/numbers/${number.id}`
      );
      return detail.number;
    })
  );
}

export const getAircallCall = async (
  credentials: AircallCredentials,
  callId: bigint
) =>
  (await request<{ call: AircallCall }>(credentials, `/calls/${callId}`)).call;

// Aircall takes 10 to 15 minutes to purge it, which is fine for a declined consent.
export const deleteAircallRecording = (
  credentials: AircallCredentials,
  callId: bigint
) => request<null>(credentials, `/calls/${callId}/recording`, "DELETE");

// The recording link is a short-lived signed URL, so it carries no credentials.
export async function downloadAircallRecording(url: string) {
  if (!url.startsWith("https://")) {
    throw new BadGatewayException("Unexpected Aircall recording link");
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new BadGatewayException(`Recording download failed (${res.status})`);
  }
  return Buffer.from(await res.arrayBuffer());
}

// The list endpoint omits a user's lines; the single-user endpoint includes them.
export const getAircallUserNumbers = async (
  credentials: AircallCredentials,
  userId: number
) =>
  (
    await request<{ user: { numbers: AircallNumber[] } }>(
      credentials,
      `/users/${userId}`
    )
  ).user.numbers;

// Rings out from whichever Aircall app the agent is signed in to; answers 204 with no call id.
export const startAircallCall = (
  credentials: AircallCredentials,
  userId: number,
  numberId: number,
  to: string
) =>
  request<null>(credentials, `/users/${userId}/calls`, "POST", {
    number_id: numberId,
    to,
  });

export const searchAircallCalls = async (
  credentials: AircallCredentials,
  params: { userId: number; from: number }
) => {
  const query = new URLSearchParams({
    user_id: String(params.userId),
    from: String(params.from),
    direction: "outbound",
    order: "asc",
    per_page: String(PER_PAGE),
  });
  return (
    await request<{ calls: AircallCall[] }>(
      credentials,
      `/calls/search?${query.toString()}`
    )
  ).calls;
};
