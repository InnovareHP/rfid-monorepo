import { STATUS_LABELS } from "./constant";

// Collapses newlines and runs of whitespace only. Never rewrite the characters
// themselves: an imported value is user data, not a token to be canonicalised.
export const normalizeOptionValue = (value: string) => {
  return value
    .replace(/\r?\n|\r/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

// Characters that render as nothing or reorder what follows them: C0/C1
// controls, soft hyphen, zero-width spaces, bidi overrides, byte-order mark.
// They make two values look identical on screen while comparing unequal, which
// is the whole problem with pasted data.
const INVISIBLE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u206A-\u206F\uFEFF]/g;

// Strips what cannot be seen and settles the encoding, then collapses runs of
// whitespace. Visible punctuation is left alone - a facility really is called
// "St. Mary's Health & Rehab, Inc." and rewriting that corrupts user data.
export const sanitizeUserText = (value: string) =>
  normalizeOptionValue(
    value.normalize("NFC").replace(INVISIBLE, "").replace(/\u00A0/g, " ")
  );

// Casing is data. A facility filed as "MedStar" is not the same on screen as
// "MEDSTAR", and folding either way loses what the user actually typed, so
// nothing here rewrites letters. The exceptions are the values whose canonical
// form is defined outside this app: an email is case-insensitive by spec, and
// a phone number carries no letters at all.
export const normalizeEmailValue = (value: string) =>
  sanitizeUserText(value).toLowerCase();

// The one place a CRM value is cleaned, whether it arrived by typing, paste,
// CSV or the public form.
export const normalizeFieldValue = (fieldType: string, value: string) => {
  const clean = sanitizeUserText(value);

  if (fieldType === "EMAIL") return clean.toLowerCase();
  if (fieldType === "PHONE") {
    const formatted = formatPhoneNumber(clean);
    // formatPhoneNumber falls back to digits alone, which drops an extension
    // or a country prefix, so anything it does not recognise stays as typed.
    return formatted.includes("(") ? formatted : clean;
  }

  return clean;
};

// Option and column names are labels the whole organization reads, so they get
// the same treatment as a value: cleaned, never recased.
export const normalizeLabel = (value: string) => sanitizeUserText(value);

// What makes two labels the same label. Comparison only - never stored.
export const labelKey = (value: string) => sanitizeUserText(value).toLowerCase();

export const normalizeKey = (value: string) => {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();
};

export const formatElapsedTime = (elapsedMs: number) => {
  const minutes = Math.floor(elapsedMs / (1000 * 60));
  const hours = Math.floor(elapsedMs / (1000 * 60 * 60));
  const days = Math.floor(elapsedMs / (1000 * 60 * 60 * 24));

  if (days >= 1) {
    return `${days} day${days > 1 ? "s" : ""} ago`;
  } else if (hours >= 1) {
    return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  } else {
    return `${minutes} minute${minutes > 1 ? "s" : ""} ago`;
  }
};

export const normalizeFieldName = (value: string) => {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();
};

export function toSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}
export function formatDateTime(dateString: string) {
  return new Date(dateString).toLocaleString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    day: "numeric",
  });
}

export function formatCapitalize(string: string) {
  return string.charAt(0).toUpperCase() + string.slice(1);
}

export const isValidHeader = (header: string) => {
  if (!header) return false;

  if (/^_+\d+$/.test(header)) return false;

  if (header.includes("�")) return false;

  if (!/[a-zA-Z0-9]/.test(header)) return false;

  return true;
};

export const normalizeHeader = (header: string) =>
  header
    .replace(/\r?\n|\r/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const mapAIAnalysisToInsights = (analysis: {
  keyInsights: string[];
  strengths: string[];
  weaknesses: string[];
  actionableRecommendations: string[];
  engagementOptimizations: string[];
}) => {
  return [
    {
      title: "Key Insights",
      items: analysis.keyInsights,
    },
    {
      title: "Strengths",
      items: analysis.strengths,
    },
    {
      title: "Weaknesses",
      items: analysis.weaknesses,
    },
    {
      title: "Actionable Recommendations",
      items: analysis.actionableRecommendations,
    },
    {
      title: "Engagement Optimizations",
      items: analysis.engagementOptimizations,
    },
  ];
};

export const getStatusLabel = (status: string): string => {
  return STATUS_LABELS[status] ?? status;
};

export const getStatusBadgeVariant = (
  status: string
): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "OPEN" || status === "IN_PROGRESS") return "default";
  return "secondary";
};

export const formatRelativeTime = (dateStr: string): string => {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return "Just now";
  if (diffMin < 60)
    return `${diffMin} ${diffMin === 1 ? "minute" : "minutes"} ago`;
  if (diffHour < 24)
    return `${diffHour} ${diffHour === 1 ? "hour" : "hours"} ago`;
  if (diffDay < 30) return `${diffDay} ${diffDay === 1 ? "day" : "days"} ago`;

  return date.toLocaleDateString();
};

export const formatDate = (dateString: string) => {
  return new Date(dateString).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

export const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

export const formatHours = (h: number | null | undefined): string => {
  if (h == null) return "—";
  if (h < 1) return "<1h";
  if (h < 24) return `${Math.round(h)}h`;
  const days = Math.floor(h / 24);
  const rem = Math.round(h % 24);
  return rem > 0 ? `${days}d ${rem}h` : `${days}d`;
};

// Stored phones are US-formatted, so a bare 10-digit number is read as +1.
export const toE164 = (phone: string): string | null => {
  const digits = phone.replace(/\D/g, "");
  if (phone.trim().startsWith("+") && digits.length >= 8) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
};

export const formatPhoneNumber = (
  phoneNumberString: string | number
): string => {
  if (!phoneNumberString) return "";

  // Remove all non-digit characters
  const cleaned = ("" + phoneNumberString).replace(/\D/g, "");

  // Match for 11 digits with leading 1: +1 (123) 456-7890
  const match11 = cleaned.match(/^1(\d{3})(\d{3})(\d{4})$/);
  if (match11) {
    return `+1 (${match11[1]}) ${match11[2]}-${match11[3]}`;
  }

  // Match for 10 digits: (123) 456-7890
  const match10 = cleaned.match(/^(\d{3})(\d{3})(\d{4})$/);
  if (match10) {
    return `(${match10[1]}) ${match10[2]}-${match10[3]}`;
  }

  // Match for 9 digits: (123) 456-789
  const match9 = cleaned.match(/^(\d{3})(\d{3})(\d{3})$/);
  if (match9) {
    return `(${match9[1]}) ${match9[2]}-${match9[3]}`;
  }

  // Return cleaned string if no pattern matches (so the UI doesn't blank out)
  return cleaned;
};

// Test: 123123123 -> (123) - 123 - 123
