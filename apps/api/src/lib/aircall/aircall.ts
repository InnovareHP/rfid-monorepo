import { BadGatewayException, BadRequestException } from "@nestjs/common";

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
  path: string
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
    headers: { Authorization: `Basic ${auth}` },
  });

  if (res.status === 401 || res.status === 403) {
    throw new BadRequestException("Invalid Aircall API ID or token");
  }
  if (!res.ok) {
    throw new BadGatewayException(`Aircall request failed (${res.status})`);
  }
  return (await res.json()) as T;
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
