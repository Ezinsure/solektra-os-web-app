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
}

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
