import { statusesFor, type WorkItem } from "../../../lib/engineering";
import type { Anchor, Board, MoveRequest, Planning, QuickFilter, ViewFilters } from "./types";

const COMPLETE = ["DONE", "RESOLVED", "CLOSED"];

/** The board's columns in reading order. Bug stages appear only when the board holds a bug or the filter asks for bugs. */
const TASK_COLUMNS = ["TODO", "IN_PROGRESS", "IN_REVIEW", "BLOCKED", "DONE"];
const BUG_COLUMNS = ["REPORTED", "CONFIRMED", "IN_PROGRESS", "IN_REVIEW", "BLOCKED", "RESOLVED", "CLOSED"];
const MIXED_COLUMNS = ["REPORTED", "CONFIRMED", "TODO", "IN_PROGRESS", "IN_REVIEW", "BLOCKED", "RESOLVED", "DONE", "CLOSED"];

export function boardColumns(items: WorkItem[], kind?: string): string[] {
  if (kind === "BUG") return BUG_COLUMNS;
  if (kind === "TASK") return TASK_COLUMNS;
  return items.some((item) => item.kind === "BUG") ? MIXED_COLUMNS : TASK_COLUMNS;
}

/** The date in Kigali as YYYY-MM-DD, which is what due dates are compared against. */
export function kigaliToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function isOverdue(item: WorkItem, today = kigaliToday()): boolean {
  return Boolean(item.dueDate) && !COMPLETE.includes(item.status) && (item.dueDate as string).slice(0, 10) < today;
}

export function matches(item: WorkItem, filters: ViewFilters, meId: string | undefined, today = kigaliToday()): boolean {
  if (filters.kind && item.kind !== filters.kind) return false;
  if (filters.priority && item.priority !== filters.priority) return false;
  if (filters.status && item.status !== filters.status) return false;
  if (filters.assigneeId && item.assignee?.id !== filters.assigneeId) return false;
  const search = filters.search?.trim().toLowerCase();
  if (search && !item.title.toLowerCase().includes(search) && !item.reference.toLowerCase().includes(search)) return false;
  for (const quick of filters.quick ?? []) {
    if (quick === "mine" && item.assignee?.id !== meId) return false;
    if (quick === "blocked" && item.status !== "BLOCKED") return false;
    if (quick === "overdue" && !isOverdue(item, today)) return false;
    if (quick === "unassigned" && item.assignee) return false;
  }
  return true;
}

export function hasFilters(filters: ViewFilters): boolean {
  return Boolean(filters.search || filters.kind || filters.priority || filters.status || filters.assigneeId || filters.quick?.length);
}

export function toggleQuick(filters: ViewFilters, quick: QuickFilter): ViewFilters {
  const current = filters.quick ?? [];
  const next = current.includes(quick) ? current.filter((entry) => entry !== quick) : [...current, quick];
  return { ...filters, quick: next };
}

/** Whether a ticket may move to a stage, with the reason when it may not. The server applies the same rules. */
export function canMoveTo(item: Pick<WorkItem, "kind" | "status">, status: string): { ok: boolean; reason?: string } {
  if (!statusesFor(item.kind).includes(status)) return { ok: false, reason: `A ${item.kind === "BUG" ? "bug" : "task"} cannot be in that stage.` };
  if (item.kind === "BUG" && status === "CLOSED" && item.status !== "RESOLVED") return { ok: false, reason: "A bug can only be closed after it is resolved." };
  return { ok: true };
}

/**
 * Turns "drop at position `index` of this lane" into an anchor. `lane` is the lane as shown and may include the
 * moved ticket, which is ignored.
 */
export function anchorAt(lane: Array<{ id: string }>, movedId: string, index: number): Anchor {
  const others = lane.filter((entry) => entry.id !== movedId);
  const at = Math.max(0, Math.min(index, others.length));
  if (others.length === 0) return {};
  if (at >= others.length) return { afterId: others[others.length - 1].id };
  return { beforeId: others[at].id };
}

/** Puts `item` into `list` at the anchor, or at the end. The item is removed from its old place first. */
export function place<T extends { id: string }>(list: T[], item: T, anchor: Anchor): T[] {
  const rest = list.filter((entry) => entry.id !== item.id);
  const target = anchor.beforeId ?? anchor.afterId;
  const at = target === undefined ? -1 : rest.findIndex((entry) => entry.id === target);
  if (at === -1) return [...rest, item];
  const index = anchor.beforeId !== undefined ? at : at + 1;
  return [...rest.slice(0, index), item, ...rest.slice(index)];
}

function moved(item: WorkItem, request: MoveRequest): WorkItem {
  const next: WorkItem = { ...item };
  const { patch } = request;
  if (patch.status !== undefined && patch.status !== item.status) {
    next.status = patch.status;
    next.blockedReason = patch.status === "BLOCKED" ? (patch.reason ?? null) : null;
  }
  if (patch.sprintId !== undefined) {
    next.sprintId = patch.sprintId;
    next.sprint = patch.sprintId ? (request.sprint ?? null) : null;
    // The server starts a backlog task that joins a sprint and returns a to-do task that leaves one.
    if (patch.status === undefined && item.kind === "TASK") {
      if (patch.sprintId && item.status === "BACKLOG") next.status = "TODO";
      else if (!patch.sprintId && item.status === "TODO") next.status = "BACKLOG";
    }
  }
  return next;
}

/** The board as it will look once the move succeeds. */
export function applyMoveToBoard(board: Board, request: MoveRequest): Board {
  const found = board.items.find((entry) => entry.id === request.item.id);
  if (!found) return board;
  const next = moved(found, request);
  // A ticket that leaves the board's sprint, or goes back to the backlog, is no longer on it.
  const leaves = board.mode === "sprint" ? next.sprintId !== board.sprint?.id : next.status === "BACKLOG";
  return { ...board, items: leaves ? board.items.filter((entry) => entry.id !== found.id) : place(board.items, next, request.anchor) };
}

/** The planning page as it will look once the move succeeds. */
export function applyMoveToPlanning(planning: Planning, request: MoveRequest): Planning {
  const source = [...planning.sprints.flatMap((sprint) => sprint.items), ...planning.backlog].find((entry) => entry.id === request.item.id);
  if (!source) return planning;
  const next = moved(source, request);
  const targetSprint = next.sprintId ?? null;
  const strip = (items: WorkItem[]) => items.filter((entry) => entry.id !== source.id);
  return {
    ...planning,
    backlog: targetSprint === null ? place(planning.backlog, next, request.anchor) : strip(planning.backlog),
    sprints: planning.sprints.map((sprint) => ({ ...sprint, items: sprint.id === targetSprint ? place(sprint.items, next, request.anchor) : strip(sprint.items) })),
  };
}

/** Counts and effort for a list of tickets, shown in section headers. */
export function totals(items: WorkItem[]) {
  const done = items.filter((entry) => COMPLETE.includes(entry.status));
  return {
    count: items.length,
    points: items.reduce((sum, entry) => sum + entry.complexity, 0),
    doneCount: done.length,
    donePoints: done.reduce((sum, entry) => sum + entry.complexity, 0),
  };
}
