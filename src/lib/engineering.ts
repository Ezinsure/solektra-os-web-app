export interface Person {
  id: string;
  firstName: string;
  lastName: string;
}

export interface ProjectSummary {
  id: string;
  key: string;
  name: string;
  status: string;
  priority: string;
  department: { id: string; name: string; code: string };
  owner: Person;
  totalCount: number;
  doneCount: number;
  openCount: number;
  blockedCount: number;
  /** Share of estimated effort that is finished. Null when nothing is estimated. */
  progress: number | null;
  _count: { items: number; members: number };
}

export interface ProjectDetail extends Omit<ProjectSummary, "_count"> {
  description: string | null;
  startDate: string | null;
  targetDate: string | null;
  overdueCount: number;
  byStatus: Record<string, number>;
  members: Array<{ id: string; role: string; user: Person }>;
  canUpdate: boolean;
  canManageMembers: boolean;
}

export interface WorkItem {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  kind: "TASK" | "BUG";
  status: string;
  priority: string;
  complexity: number;
  version: number;
  blockedReason: string | null;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  assignee: Person | null;
  reporter: Person;
  commentCount: number;
  rank?: number;
  sprintId?: string | null;
  sprint?: { id: string; name: string; status: string } | null;
  /** Set when the task was created from a meeting summary point. */
  sourceMeeting?: { id: string; title: string } | null;
}

export interface WorkLink {
  id: string;
  reference: string;
  title: string;
  status: string;
}

export interface WorkDetail extends WorkItem {
  dependsOn: WorkLink[];
  blocks: WorkLink[];
  /** Seconds spent in each stage, in the order the stages were first entered. */
  stageTimes: Array<{ status: string; seconds: number }>;
  project: { id: string; key: string; name: string; departmentId: string };
}

export interface HistoryEntry {
  id: string;
  type: "CREATED" | "STATUS" | "ASSIGNEE" | "PRIORITY" | "DUE_DATE" | "COMPLEXITY" | "TITLE" | "SPRINT";
  fromValue: string | null;
  toValue: string | null;
  fromUser: Person | null;
  toUser: Person | null;
  actor: Person;
  reason: string | null;
  createdAt: string;
  summary: string;
}

export interface CommentEntry {
  id: string;
  body: string;
  author: Person;
  createdAt: string;
}

/** The fields of a ticket that can be changed from the interface. */
export interface WorkPatch {
  title?: string;
  description?: string | null;
  status?: string;
  priority?: string;
  assigneeId?: string | null;
  dueDate?: string | null;
  complexity?: number;
  /** null returns the ticket to the backlog. */
  sprintId?: string | null;
  /** Required when moving to Blocked. */
  reason?: string;
}

export const COMPLEXITY_POINTS = [1, 2, 3, 5, 8, 13];

export const TASK_STATUSES = ["BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", "BLOCKED"];
export const BUG_STATUSES = ["REPORTED", "CONFIRMED", "IN_PROGRESS", "IN_REVIEW", "RESOLVED", "CLOSED", "BLOCKED"];
export const PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
export const PROJECT_STATUSES = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"];

export function statusesFor(kind: string): string[] {
  return kind === "BUG" ? BUG_STATUSES : TASK_STATUSES;
}

/** Turns an enum value such as IN_PROGRESS into "In progress". */
export function labelize(value: string): string {
  const text = value.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function fullName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`;
}

/** Formats a number of seconds as "2d 4h", "3h 20m", or "under a minute". */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return "under a minute";
  const minutes = Math.floor(seconds / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
  return `${rest}m`;
}