import type { WorkItem } from "../../../lib/engineering";

export type SprintStatus = "PLANNED" | "ACTIVE" | "COMPLETED";

export interface Sprint {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  status: SprintStatus;
  startsOn: string | null;
  endsOn: string | null;
  startedAt: string | null;
  completedAt: string | null;
  version: number;
  committedCount: number | null;
  completedCount: number | null;
  carriedCount: number | null;
  committedComplexity: number | null;
  completedComplexity: number | null;
}

export interface SprintWithItems extends Sprint {
  items: WorkItem[];
}

export interface Planning {
  canManage: boolean;
  sprints: SprintWithItems[];
  backlog: WorkItem[];
  backlogTruncated: boolean;
  history: Sprint[];
}

export interface Board {
  mode: "sprint" | "all";
  sprint: Sprint | null;
  sprints: Array<{ id: string; name: string; status: SprintStatus }>;
  truncated: boolean;
  canManage: boolean;
  items: WorkItem[];
}

export type QuickFilter = "mine" | "blocked" | "overdue" | "unassigned";
export type Density = "comfortable" | "compact";

export interface ViewFilters {
  search?: string;
  kind?: string;
  priority?: string;
  status?: string;
  assigneeId?: string;
  quick?: QuickFilter[];
  density?: Density;
}

export interface SavedView {
  id: string;
  projectId: string;
  name: string;
  filters: ViewFilters;
}

/** Where a ticket should land in a list: just above or just below another ticket. */
export interface Anchor {
  beforeId?: string;
  afterId?: string;
}

/** The lane a ticket is dropped into: a board column, a sprint, or the backlog. */
export type LaneTarget = { kind: "status"; status: string } | { kind: "sprint"; sprintId: string | null };

export interface MoveRequest {
  item: WorkItem;
  /** Fields to change on the ticket. Empty when the ticket only changes position. */
  patch: { status?: string; sprintId?: string | null; reason?: string };
  /** The sprint the ticket joins, so its name is on screen at once. Null for the backlog. */
  sprint?: { id: string; name: string; status: string } | null;
  anchor: Anchor;
}
