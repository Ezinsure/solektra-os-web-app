import { can, type SessionProfile } from "../../services/auth/session";
import type { Person } from "../../lib/engineering";

/**
 * Whether the person can edit a ticket. This mirrors the server rule, which is the one that decides:
 * leads who can assign or manage the project may edit any ticket, other people only tickets they
 * reported or are assigned to. It only decides which controls are enabled.
 */
export function canEditItem(profile: SessionProfile | null, item: { assignee: Person | null; reporter: Person }): boolean {
  if (!profile) return false;
  if (can(profile, "tasks.assign") || can(profile, "projects.update")) return true;
  const involved = item.assignee?.id === profile.id || item.reporter.id === profile.id;
  return involved && (can(profile, "tasks.update") || can(profile, "bugs.update"));
}
