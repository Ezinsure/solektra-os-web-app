import type { Series } from "../../components/charts/Charts";
import { labelize } from "../../lib/engineering";

/** Stages in the order a ticket normally passes through them. Done is listed first so it sits at the bottom of a stacked chart. */
export const FLOW_SERIES: Series[] = [
  { id: "done", label: "Done", color: "var(--t-teal)" },
  { id: "review", label: "In review", color: "var(--t-amber)" },
  { id: "progress", label: "In progress", color: "var(--t-primary)" },
  { id: "blocked", label: "Blocked", color: "var(--t-danger)" },
  { id: "todo", label: "To do", color: "var(--t-neutral)" },
  { id: "backlog", label: "Backlog", color: "var(--t-line-strong)" },
];

export const STATUS_COLORS: Record<string, string> = {
  BACKLOG: "var(--t-line-strong)",
  REPORTED: "var(--t-line-strong)",
  TODO: "var(--t-neutral)",
  CONFIRMED: "var(--t-neutral)",
  IN_PROGRESS: "var(--t-primary)",
  IN_REVIEW: "var(--t-amber)",
  BLOCKED: "var(--t-danger)",
  DONE: "var(--t-teal)",
  RESOLVED: "var(--t-teal)",
  CLOSED: "var(--t-teal)",
};

export const PRIORITY_COLORS: Record<string, string> = {
  CRITICAL: "var(--t-danger)",
  HIGH: "var(--t-amber)",
  MEDIUM: "var(--t-primary)",
  LOW: "var(--t-line-strong)",
};

const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** "2026-12-07" as "7 Dec". The key is a calendar day, so no time zone shifts it. */
export function formatDay(key: string): string {
  return SHORT.format(new Date(`${key}T00:00:00Z`));
}

export function formatWeek(key: string): string {
  return `Week of ${formatDay(key)}`;
}

export function formatDays(value: number | null): string {
  return value === null ? "—" : `${value} ${value === 1 ? "day" : "days"}`;
}

export function formatHours(value: number | null): string {
  if (value === null) return "—";
  return value >= 48 ? `${Math.round((value / 24) * 10) / 10} days` : `${value} h`;
}

export function stageLabel(status: string): string {
  return labelize(status);
}

export function percent(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

/** How a measure moved against the previous period, in words. Higher is not always better, so no colour is implied. */
export function change(current: number | null, previous: number | null, unit = ""): string {
  if (current === null || previous === null) return "No earlier period to compare";
  if (current === previous) return "Same as the previous period";
  const delta = Math.round((current - previous) * 10) / 10;
  return `${delta > 0 ? "Up" : "Down"} ${Math.abs(delta)}${unit} from ${previous}${unit}`;
}
