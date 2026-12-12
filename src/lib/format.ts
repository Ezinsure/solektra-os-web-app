const TIME_ZONE = "Africa/Kigali";

/** "12 Dec 2026, 14:30" in Kigali time. */
export function formatDateTime(value: string | Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

/** "12 Dec 2026". Accepts a date only value such as 2026-12-12 or a full timestamp. */
export function formatDate(value: string | Date): string {
  const text = typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
  const [year, month, day] = text.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago", or the date for anything older than a week. */
export function timeAgo(value: string | Date, now: Date = new Date()): string {
  const seconds = Math.round((now.getTime() - new Date(value).getTime()) / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  if (days < 8) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return formatDate(new Date(value));
}

const KIGALI_OFFSET_MS = 2 * 60 * 60 * 1000;

/** The value for a datetime-local field, showing a moment as Kigali clock time. */
export function toKigaliInput(value: string | Date): string {
  return new Date(new Date(value).getTime() + KIGALI_OFFSET_MS).toISOString().slice(0, 16);
}

/** The moment a datetime-local field means when it is read as Kigali clock time. Null when empty or invalid. */
export function fromKigaliInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(`${value}:00+02:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
