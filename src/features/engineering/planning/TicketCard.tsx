import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { Avatar } from "../../../components/Avatar";
import { Badge, statusTone } from "../../../components/ui";
import { fullName, labelize, statusesFor, type WorkItem } from "../../../lib/engineering";
import { formatDate } from "../../../lib/format";
import { canMoveTo, isOverdue } from "./logic";
import type { Density } from "./types";

/** The face of a ticket on the board and in the backlog. It carries no controls, so it can also be the drag preview. */
export function TicketFace({ item, density = "comfortable" }: { item: WorkItem; density?: Density }) {
  const compact = density === "compact";
  const overdue = isOverdue(item);
  return (
    <div className={`grid min-w-0 ${compact ? "gap-1" : "gap-2"}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[12px] text-neutral">{item.reference}</span>
        <span className="flex items-center gap-1.5">
          {item.kind === "BUG" ? <Badge tone="danger">Bug</Badge> : null}
          <Badge tone={statusTone(item.priority)}>{labelize(item.priority)}</Badge>
        </span>
      </div>
      <span className="text-[13px] font-medium leading-snug">{item.title}</span>
      {item.status === "BLOCKED" && item.blockedReason && !compact ? <span className="text-[12px] text-danger-ink">Blocked: {item.blockedReason}</span> : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-neutral">
        <span title="Complexity points">{item.complexity} pts</span>
        {item.dueDate ? <span className={overdue ? "font-medium text-danger-ink" : undefined}>{overdue ? "Overdue " : "Due "}{formatDate(item.dueDate)}</span> : null}
        {item.assignee ? (
          <span className="ml-auto flex items-center gap-1.5">
            <Avatar firstName={item.assignee.firstName} lastName={item.assignee.lastName} id={item.assignee.id} size="sm" />
            {compact ? null : fullName(item.assignee)}
          </span>
        ) : (
          <span className="ml-auto">Unassigned</span>
        )}
      </div>
    </div>
  );
}

/**
 * The controls that do what dragging does, for keyboard and touch use: a menu to choose the stage and buttons
 * to move the ticket up or down its list.
 */
export function MoveControls({
  item,
  onStatus,
  onUp,
  onDown,
  first,
  last,
}: {
  item: WorkItem;
  onStatus: (status: string) => void;
  onUp: () => void;
  onDown: () => void;
  first: boolean;
  last: boolean;
}) {
  return (
    <div className="flex items-center gap-1">
      <select
        aria-label={`Move ${item.reference} to stage`}
        value={item.status}
        onChange={(event) => onStatus(event.target.value)}
        className="min-w-0 flex-1 rounded-control border border-line bg-surface px-1.5 py-1 text-[12px]"
      >
        {statusesFor(item.kind).map((status) => (
          <option key={status} value={status} disabled={!canMoveTo(item, status).ok}>
            {labelize(status)}
          </option>
        ))}
      </select>
      <button type="button" aria-label={`Move ${item.reference} up`} disabled={first} onClick={onUp} className="rounded-control p-1 text-neutral hover:bg-cloud hover:text-ink disabled:opacity-40">
        <ArrowUp size={14} aria-hidden="true" />
      </button>
      <button type="button" aria-label={`Move ${item.reference} down`} disabled={last} onClick={onDown} className="rounded-control p-1 text-neutral hover:bg-cloud hover:text-ink disabled:opacity-40">
        <ArrowDown size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export function Grip() {
  return <GripVertical size={14} aria-hidden="true" className="shrink-0 text-neutral" />;
}
