// Shared by the page and the route's validateSearch, so it cannot live in the
// component file without breaking fast refresh.
export const HISTORY_TABS = ["changes", "emails", "follow-ups"] as const;

export type HistoryTab = (typeof HISTORY_TABS)[number];

export const isHistoryTab = (value: unknown): value is HistoryTab =>
  typeof value === "string" && HISTORY_TABS.includes(value as HistoryTab);
