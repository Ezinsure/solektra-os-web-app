import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Progress } from "../../../components/Progress";
import { SkeletonLines } from "../../../components/Skeleton";
import { Badge, Button, Empty, statusTone } from "../../../components/ui";
import { labelize, type WorkItem } from "../../../lib/engineering";
import { formatDate } from "../../../lib/format";
import { can, useSession } from "../../../services/auth/session";
import { BlockDialog } from "../BlockDialog";
import { canEditItem } from "../permissions";
import { DndLanes, useLane, useTicketDrag, type DropTarget } from "./Dnd";
import { anchorAt, boardColumns, canMoveTo, matches, totals } from "./logic";
import { boardQuery } from "./queries";
import { CompleteSprintDialog } from "./SprintDialogs";
import { MoveControls, TicketFace } from "./TicketCard";
import type { Density, MoveRequest, ViewFilters } from "./types";
import { useMoveWork } from "./useMoveWork";

function Card({
  item,
  laneId,
  density,
  selected,
  draggable,
  index,
  count,
  onOpen,
  onStatus,
  onShift,
}: {
  item: WorkItem;
  laneId: string;
  density: Density;
  selected: boolean;
  draggable: boolean;
  index: number;
  count: number;
  onOpen: (id: string) => void;
  onStatus: (item: WorkItem, status: string) => void;
  onShift: (item: WorkItem, delta: number) => void;
}) {
  const drag = useTicketDrag(item, laneId, !draggable);
  return (
    <li
      ref={drag.ref}
      {...(draggable ? drag.listeners : {})}
      data-testid="board-card"
      className={`grid gap-2 border bg-surface p-2.5 ${selected ? "border-primary" : "border-line"} ${draggable ? "cursor-grab touch-manipulation" : ""} ${drag.dragging ? "opacity-40" : ""}`}
    >
      <button type="button" onClick={() => onOpen(item.id)} aria-label={`Open ${item.reference}: ${item.title}`} className="block w-full text-left">
        <TicketFace item={item} density={density} />
      </button>
      {draggable ? <MoveControls item={item} onStatus={(status) => onStatus(item, status)} onUp={() => onShift(item, -1)} onDown={() => onShift(item, 1)} first={index === 0} last={index === count - 1} /> : null}
    </li>
  );
}

function Column({ status, items, children, disabled }: { status: string; items: WorkItem[]; children: React.ReactNode; disabled: boolean }) {
  const lane = useLane(`status:${status}`, disabled);
  const sums = totals(items);
  return (
    <section ref={lane.ref} aria-label={labelize(status)} className={`flex w-[17rem] shrink-0 flex-col border border-line ${lane.over ? "bg-primary-soft" : "bg-cloud"} ${disabled ? "opacity-60" : ""}`}>
      <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold">
          {labelize(status)}
          <Badge tone={statusTone(status)}>{sums.count}</Badge>
        </h3>
        <span className="text-[12px] text-neutral">{sums.points} pts</span>
      </header>
      <ul className="grid min-h-[4rem] content-start gap-2 p-2">{children}</ul>
    </section>
  );
}

/** The kanban board for the active sprint, or for all started work when no sprint is running. */
export function BoardView({ projectId, filters, openId, onOpen, onPlan }: { projectId: string; filters: ViewFilters; openId: string | null; onOpen: (id: string) => void; onPlan: () => void }) {
  const { profile } = useSession();
  const [sprintId, setSprintId] = useState<string | undefined>(undefined);
  const [completing, setCompleting] = useState(false);
  const [blocking, setBlocking] = useState<{ item: WorkItem; anchor: MoveRequest["anchor"] } | null>(null);
  const [dragging, setDragging] = useState<WorkItem | null>(null);
  const query = useQuery(boardQuery(projectId, sprintId));
  const { move } = useMoveWork(projectId);
  const density: Density = filters.density ?? "comfortable";

  const board = query.data?.data;
  const visible = useMemo(() => (board ? board.items.filter((item) => matches(item, filters, profile?.id)) : []), [board, filters, profile?.id]);
  const columns = boardColumns(board?.items ?? [], filters.kind);

  if (query.isPending) return <div aria-busy="true" aria-label="Loading board"><SkeletonLines lines={5} /></div>;
  if (query.isError || !board) return <p role="alert" className="py-6 text-[14px] text-danger-ink">The board could not be loaded. Check your connection and try again.</p>;

  const lane = (status: string) => visible.filter((item) => item.status === status);

  function requestMove(item: WorkItem, status: string, anchor: MoveRequest["anchor"], reason?: string) {
    const allowed = canMoveTo(item, status);
    if (!allowed.ok) return;
    if (status === "BLOCKED" && item.status !== "BLOCKED" && reason === undefined) {
      setBlocking({ item, anchor });
      return;
    }
    move({ item, patch: status === item.status ? {} : { status, ...(reason ? { reason } : {}) }, anchor });
  }

  function handleDrop(item: WorkItem, target: DropTarget) {
    if (!target.laneId.startsWith("status:")) return;
    const status = target.laneId.slice("status:".length);
    const laneItems = lane(status);
    const anchor = target.overItemId
      ? target.placement === "before"
        ? { beforeId: target.overItemId }
        : { afterId: target.overItemId }
      : anchorAt(laneItems, item.id, laneItems.length);
    requestMove(item, status, anchor);
  }

  function shift(item: WorkItem, delta: number) {
    const laneItems = lane(item.status);
    const at = laneItems.findIndex((entry) => entry.id === item.id);
    const neighbour = laneItems[at + delta];
    if (!neighbour) return;
    move({ item, patch: {}, anchor: delta < 0 ? { beforeId: neighbour.id } : { afterId: neighbour.id } });
  }

  const sums = totals(board.items);
  const unfinished = board.items.filter((item) => !["DONE", "RESOLVED", "CLOSED"].includes(item.status)).length;
  const sprint = board.sprint;
  const planned = board.sprints.filter((entry) => entry.status === "PLANNED");

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          {board.mode === "sprint" && sprint ? (
            <>
              <h2 className="flex flex-wrap items-center gap-2 text-[16px] font-semibold">
                {sprint.name}
                <Badge tone={statusTone(sprint.status === "ACTIVE" ? "ACTIVE" : "TODO")}>{labelize(sprint.status)}</Badge>
              </h2>
              {sprint.goal ? <p className="max-w-3xl text-[13px] text-neutral">{sprint.goal}</p> : null}
              <p className="text-[12px] text-neutral">
                {sprint.startsOn ? formatDate(sprint.startsOn) : "No start"} to {sprint.endsOn ? formatDate(sprint.endsOn) : "no end"} · {sums.doneCount} of {sums.count} tickets done · {sums.donePoints} of {sums.points} points
              </p>
              <div className="w-64">
                <Progress value={sums.points === 0 ? 0 : Math.round((sums.donePoints / sums.points) * 100)} label={`Progress of ${sprint.name}`} />
              </div>
            </>
          ) : (
            <>
              <h2 className="text-[16px] font-semibold">All started work</h2>
              <p className="text-[13px] text-neutral">No sprint is running, so the board shows every ticket that has been started or finished in the last two weeks.</p>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {board.sprints.length > 1 || sprintId ? (
            <label className="flex items-center gap-2 text-[13px]">
              <span className="text-neutral">Sprint</span>
              <select aria-label="Sprint" value={sprintId ?? ""} onChange={(event) => setSprintId(event.target.value || undefined)} className="rounded-control border border-line bg-surface px-2 py-1.5 text-[13px]">
                <option value="">Current</option>
                {board.sprints.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {board.canManage && sprint?.status === "ACTIVE" ? (
            <Button type="button" variant="secondary" onClick={() => setCompleting(true)}>
              Complete sprint
            </Button>
          ) : null}
          {board.mode === "all" && can(profile, "sprints.manage") ? (
            <Button type="button" variant="secondary" onClick={onPlan}>
              Plan a sprint
            </Button>
          ) : null}
        </div>
      </div>
      {board.truncated ? <p role="status" className="text-[13px] text-amber-ink">This board shows the first 500 tickets. Use the filters to narrow it down.</p> : null}
      {board.items.length === 0 ? (
        <Empty>{board.mode === "sprint" ? "Nothing is in this sprint yet. Add tickets from the backlog." : "Nothing has been started yet. Start a ticket or plan a sprint."}</Empty>
      ) : (
        <DndLanes
          onDrop={handleDrop}
          onActive={setDragging}
          renderOverlay={(item) => (
            <div className="w-[16rem] border border-primary bg-surface p-2.5 shadow-pop">
              <TicketFace item={item} density={density} />
            </div>
          )}
        >
          <div className="flex gap-3 overflow-x-auto pb-3">
            {columns.map((status) => {
              const items = lane(status);
              const refused = dragging !== null && !canMoveTo(dragging, status).ok;
              return (
                <Column key={status} status={status} items={items} disabled={refused}>
                  {items.length === 0 ? <li className="px-1 py-3 text-center text-[12px] text-neutral">No tickets</li> : null}
                  {items.map((item, index) => (
                    <Card
                      key={item.id}
                      item={item}
                      laneId={`status:${status}`}
                      density={density}
                      selected={item.id === openId}
                      draggable={canEditItem(profile, item)}
                      index={index}
                      count={items.length}
                      onOpen={onOpen}
                      onStatus={(target, next) => requestMove(target, next, {})}
                      onShift={shift}
                    />
                  ))}
                </Column>
              );
            })}
          </div>
        </DndLanes>
      )}
      <BlockDialog
        reference={blocking?.item.reference ?? null}
        onCancel={() => setBlocking(null)}
        onSubmit={(reason) => {
          if (blocking) requestMove(blocking.item, "BLOCKED", blocking.anchor, reason);
          setBlocking(null);
        }}
      />
      <CompleteSprintDialog
        projectId={projectId}
        sprint={completing ? sprint : null}
        doneCount={sums.doneCount}
        openCount={unfinished}
        planned={planned}
        onClose={() => setCompleting(false)}
      />
    </div>
  );
}
