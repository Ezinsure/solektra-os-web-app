import type { QueryClient } from "@tanstack/react-query";
import { formatDate } from "../../lib/format";
import { fullName, labelize, type Person, type WorkDetail, type WorkItem, type WorkPatch } from "../../lib/engineering";
import type { ApiSuccess } from "../../services/api/client";

/** A change the user made, together with what is needed to show it before the server answers. */
export interface WorkChange {
  /** The ticket as the user saw it when they made the change. */
  item: WorkItem;
  patch: WorkPatch;
  /** The person being assigned, so their name appears at once. */
  assignee?: Person | null;
  /** True when this change reverses an earlier one, so no second Undo is offered. */
  isUndo?: boolean;
  /** Skip the confirmation message. Used when the screen already shows the saved state. */
  quiet?: boolean;
}

export interface Conflict {
  change: WorkChange;
  /** The ticket as it is on the server now. */
  current: WorkItem;
}

export const workItemKey = (id: string) => ["work-item", id] as const;

/** Applies a change to a ticket the way the server will, so the screen can update first. */
export function applyPatch<T extends WorkItem>(item: T, patch: WorkPatch, assignee?: Person | null): T {
  const next = { ...item };
  if (patch.title !== undefined) next.title = patch.title;
  if (patch.description !== undefined) next.description = patch.description;
  if (patch.priority !== undefined) next.priority = patch.priority;
  if (patch.complexity !== undefined) next.complexity = patch.complexity;
  if (patch.dueDate !== undefined) next.dueDate = patch.dueDate;
  if (patch.status !== undefined && patch.status !== item.status) {
    next.status = patch.status;
    next.blockedReason = patch.status === "BLOCKED" ? (patch.reason ?? null) : null;
  }
  if (patch.assigneeId !== undefined) {
    next.assignee = patch.assigneeId === null ? null : (assignee ?? item.assignee);
  }
  return next;
}

/** The change that puts a ticket back as it was. Only fields with a meaningful old value are included. */
export function inversePatch(before: WorkItem, patch: WorkPatch): WorkPatch {
  const undo: WorkPatch = {};
  if (patch.status !== undefined) {
    undo.status = before.status;
    if (before.status === "BLOCKED" && before.blockedReason) undo.reason = before.blockedReason;
  }
  if (patch.priority !== undefined) undo.priority = before.priority;
  if (patch.assigneeId !== undefined) undo.assigneeId = before.assignee?.id ?? null;
  if (patch.dueDate !== undefined) undo.dueDate = before.dueDate ? before.dueDate.slice(0, 10) : null;
  if (patch.complexity !== undefined) undo.complexity = before.complexity;
  return undo;
}

/** Changes that are quick to reverse and so offer an Undo. Text edits do not. */
export function isReversible(patch: WorkPatch): boolean {
  return (["status", "priority", "assigneeId", "dueDate", "complexity"] as const).some((field) => patch[field] !== undefined);
}

/** A short sentence for the confirmation message, such as "Moved to In review." */
export function describePatch(reference: string, patch: WorkPatch, assignee?: Person | null): string {
  const parts: string[] = [];
  if (patch.status !== undefined) parts.push(`moved to ${labelize(patch.status).toLowerCase()}`);
  if (patch.assigneeId !== undefined) parts.push(patch.assigneeId === null ? "unassigned" : `assigned to ${assignee ? fullName(assignee) : "the new assignee"}`);
  if (patch.priority !== undefined) parts.push(`priority set to ${labelize(patch.priority).toLowerCase()}`);
  if (patch.dueDate !== undefined) parts.push(patch.dueDate ? `due ${formatDate(patch.dueDate)}` : "due date removed");
  if (patch.complexity !== undefined) parts.push(`complexity set to ${patch.complexity}`);
  if (patch.title !== undefined) parts.push("renamed");
  if (patch.description !== undefined) parts.push("description updated");
  const text = parts.join(", ");
  return `${reference}: ${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

type ListCache = ApiSuccess<WorkItem[]>;
type DetailCache = ApiSuccess<WorkDetail>;

/** The freshest copy of a ticket held in any cache. */
export function cachedItem(client: QueryClient, id: string): WorkItem | undefined {
  const detail = client.getQueryData<DetailCache>(workItemKey(id));
  if (detail) return detail.data;
  for (const [, list] of client.getQueriesData<ListCache>({ queryKey: ["work"] })) {
    const found = list?.data.find((item) => item.id === id);
    if (found) return found;
  }
  return undefined;
}

/** Rewrites one ticket everywhere it is cached: the open lists and the detail view. */
export function updateItemCaches(client: QueryClient, id: string, change: (item: WorkItem) => WorkItem) {
  client.setQueriesData<ListCache>({ queryKey: ["work"] }, (list) =>
    list ? { ...list, data: list.data.map((item) => (item.id === id ? change(item) : item)) } : list,
  );
  client.setQueryData<DetailCache>(workItemKey(id), (detail) => (detail ? { ...detail, data: change(detail.data) as WorkDetail } : detail));
}
