import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { SkeletonLines } from "../../../components/Skeleton";
import { toast } from "../../../components/toast";
import { Badge, Button, statusTone } from "../../../components/ui";
import { fullName, labelize, type Person, type WorkItem } from "../../../lib/engineering";
import { formatDate } from "../../../lib/format";
import { ApiError, apiRequest } from "../../../services/api/client";
import { can, useSession } from "../../../services/auth/session";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { canEditItem } from "../permissions";
import { BulkBar } from "./BulkBar";
import { DndLanes, useLane, useTicketDrag, type DropTarget } from "./Dnd";
import { anchorAt, isOverdue, matches, totals } from "./logic";
import { planningQuery } from "./queries";
import { CompleteSprintDialog, SprintFormDialog, StartSprintDialog } from "./SprintDialogs";
import { Grip } from "./TicketCard";
import type { Density, MoveRequest, Sprint, SprintWithItems, ViewFilters } from "./types";
import { useMoveWork } from "./useMoveWork";

interface Lane {
  /** "backlog" or the sprint id. */
  id: string;
  sprint: SprintWithItems | null;
  items: WorkItem[];
}

function Row({
  item,
  laneId,
  density,
  checked,
  selected,
  draggable,
  first,
  last,
  targets,
  onCheck,
  onOpen,
  onTarget,
  onShift,
}: {
  item: WorkItem;
  laneId: string;
  density: Density;
  checked: boolean;
  selected: boolean;
  draggable: boolean;
  first: boolean;
  last: boolean;
  targets: Array<{ id: string; name: string }>;
  onCheck: (id: string, on: boolean) => void;
  onOpen: (id: string) => void;
  onTarget: (item: WorkItem, sprintId: string | null) => void;
  onShift: (item: WorkItem, delta: number) => void;
}) {
  const drag = useTicketDrag(item, laneId, !draggable);
  const overdue = isOverdue(item);
  return (
    <li
      ref={drag.ref}
      {...(draggable ? drag.listeners : {})}
      data-testid="backlog-row"
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-3 ${density === "compact" ? "py-1" : "py-2.5"} ${selected ? "bg-primary-soft" : "bg-surface"} ${draggable ? "cursor-grab" : ""} ${drag.dragging ? "opacity-40" : ""}`}
    >
      {draggable ? <Grip /> : <span className="w-3.5" />}
      <input type="checkbox" aria-label={`Select ${item.reference}`} checked={checked} onChange={(event) => onCheck(item.id, event.target.checked)} onPointerDown={(event) => event.stopPropagation()} />
      <span className="w-20 shrink-0 font-mono text-[12px] text-neutral">{item.reference}</span>
      <button type="button" onClick={() => onOpen(item.id)} aria-label={`Open ${item.reference}: ${item.title}`} className="min-w-0 flex-1 truncate text-left text-[13px] font-medium text-primary hover:underline">
        {item.title}
      </button>
      {item.kind === "BUG" ? <Badge tone="danger">Bug</Badge> : null}
      <Badge tone={statusTone(item.priority)}>{labelize(item.priority)}</Badge>
      <Badge tone={statusTone(item.status)}>{labelize(item.status)}</Badge>
      <span className="w-12 shrink-0 text-right text-[12px] text-neutral">{item.complexity} pts</span>
      {item.dueDate && overdue ? <span className="text-[12px] font-medium text-danger-ink">Overdue {formatDate(item.dueDate)}</span> : null}
      <span className="w-32 shrink-0 truncate text-[12px] text-neutral">{item.assignee ? fullName(item.assignee) : "Unassigned"}</span>
      {draggable ? (
        <span className="flex items-center gap-1" onPointerDown={(event) => event.stopPropagation()}>
          <select aria-label={`Move ${item.reference} to`} value={item.sprintId ?? ""} onChange={(event) => onTarget(item, event.target.value || null)} className="max-w-[9rem] rounded-control border border-line bg-surface px-1.5 py-1 text-[12px]">
            <option value="">Backlog</option>
            {targets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.name}
              </option>
            ))}
          </select>
          <button type="button" aria-label={`Move ${item.reference} up`} disabled={first} onClick={() => onShift(item, -1)} className="rounded-control p-1 text-neutral hover:bg-cloud hover:text-ink disabled:opacity-40">
            <ArrowUp size={14} aria-hidden="true" />
          </button>
          <button type="button" aria-label={`Move ${item.reference} down`} disabled={last} onClick={() => onShift(item, 1)} className="rounded-control p-1 text-neutral hover:bg-cloud hover:text-ink disabled:opacity-40">
            <ArrowDown size={14} aria-hidden="true" />
          </button>
        </span>
      ) : null}
    </li>
  );
}

function Section({ lane, title, children, empty, actions, description }: { lane: Lane; title: string; children: React.ReactNode; empty: string; actions?: React.ReactNode; description?: React.ReactNode }) {
  const area = useLane(lane.id);
  const sums = totals(lane.items);
  return (
    <section ref={area.ref} aria-label={title} className={`border border-line ${area.over ? "bg-primary-soft" : "bg-surface"}`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-cloud px-3 py-2.5">
        <div className="grid gap-0.5">
          <h3 className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">{title}</h3>
          {description}
          <p className="text-[12px] text-neutral">
            {sums.count} {sums.count === 1 ? "ticket" : "tickets"} · {sums.points} pts{lane.sprint ? ` · ${sums.donePoints} pts done` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">{actions}</div>
      </header>
      <ul className="min-h-[3rem]">
        {lane.items.length === 0 ? <li className="px-3 py-4 text-center text-[13px] text-neutral">{empty}</li> : children}
      </ul>
    </section>
  );
}

/** Sprints in order, then the backlog. Tickets move between them by dragging or with the menu on each row. */
export function PlanningView({
  projectId,
  filters,
  openId,
  onOpen,
  onAddWork,
  people,
}: {
  projectId: string;
  filters: ViewFilters;
  openId: string | null;
  onOpen: (id: string) => void;
  onAddWork: () => void;
  people: Person[];
}) {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const query = useQuery(planningQuery(projectId));
  const { move } = useMoveWork(projectId);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [sprintForm, setSprintForm] = useState<Sprint | "new" | null>(null);
  const [starting, setStarting] = useState<SprintWithItems | null>(null);
  const [completing, setCompleting] = useState<SprintWithItems | null>(null);
  const [deleting, setDeleting] = useState<SprintWithItems | null>(null);
  const density: Density = filters.density ?? "comfortable";
  const plan = query.data?.data;

  const remove = useMutation({
    mutationFn: (sprint: Sprint) => apiRequest(`/engineering/sprints/${sprint.id}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeleting(null);
      toast("Sprint deleted. Its tickets are back in the backlog.");
      for (const key of ["planning", "board", "work"]) void queryClient.invalidateQueries({ queryKey: [key] });
    },
    onError: (caught) => {
      setDeleting(null);
      toast(caught instanceof ApiError ? caught.message : "Could not delete the sprint.", "error");
    },
  });

  const lanes: Lane[] = useMemo(() => {
    if (!plan) return [];
    const visible = (items: WorkItem[]) => items.filter((item) => matches(item, filters, profile?.id));
    return [
      ...plan.sprints.map((sprint) => ({ id: sprint.id, sprint, items: visible(sprint.items) })),
      { id: "backlog", sprint: null, items: visible(plan.backlog) },
    ];
  }, [plan, filters, profile?.id]);

  if (query.isPending) return <div aria-busy="true" aria-label="Loading planning"><SkeletonLines lines={5} /></div>;
  if (query.isError || !plan) return <p role="alert" className="py-6 text-[14px] text-danger-ink">The backlog could not be loaded. Check your connection and try again.</p>;

  const targets = plan.sprints.map((sprint) => ({ id: sprint.id, name: sprint.name, status: sprint.status }));
  const everything = [...plan.sprints.flatMap((sprint) => sprint.items), ...plan.backlog];
  const selectedItems = everything.filter((item) => checked.has(item.id));
  const active = plan.sprints.find((sprint) => sprint.status === "ACTIVE");
  const canAssign = can(profile, "tasks.assign");

  function check(id: string, on: boolean) {
    setChecked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toLane(item: WorkItem, laneId: string, anchor: MoveRequest["anchor"]) {
    const target = laneId === "backlog" ? null : laneId;
    const sprint = target ? plan?.sprints.find((entry) => entry.id === target) : null;
    const changesLane = (item.sprintId ?? null) !== target;
    move({
      item,
      patch: changesLane ? { sprintId: target } : {},
      sprint: sprint ? { id: sprint.id, name: sprint.name, status: sprint.status } : null,
      anchor,
    });
  }

  function handleDrop(item: WorkItem, target: DropTarget) {
    const lane = lanes.find((entry) => entry.id === target.laneId);
    if (!lane) return;
    const anchor = target.overItemId ? (target.placement === "before" ? { beforeId: target.overItemId } : { afterId: target.overItemId }) : anchorAt(lane.items, item.id, lane.items.length);
    toLane(item, target.laneId, anchor);
  }

  function shift(item: WorkItem, delta: number) {
    const lane = lanes.find((entry) => entry.items.some((candidate) => candidate.id === item.id));
    if (!lane) return;
    const at = lane.items.findIndex((candidate) => candidate.id === item.id);
    const neighbour = lane.items[at + delta];
    if (neighbour) move({ item, patch: {}, anchor: delta < 0 ? { beforeId: neighbour.id } : { afterId: neighbour.id } });
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-neutral">Drag tickets between sprints and the backlog, or use the menu on each row. Order is saved for everyone.</p>
        <div className="flex flex-wrap gap-2">
          {plan.canManage ? (
            <Button type="button" variant="secondary" onClick={() => setSprintForm("new")}>
              Create sprint
            </Button>
          ) : null}
          {can(profile, "tasks.create") || can(profile, "bugs.create") ? (
            <Button type="button" onClick={onAddWork}>
              Add work
            </Button>
          ) : null}
        </div>
      </div>

      {selectedItems.length > 0 ? (
        <BulkBar
          projectId={projectId}
          selected={selectedItems}
          people={people}
          sprints={targets}
          canAssign={canAssign}
          canPlan={plan.canManage}
          onClear={() => setChecked(new Set())}
          onKeepFailed={(ids) => setChecked(new Set(ids))}
        />
      ) : null}

      <DndLanes
        onDrop={handleDrop}
        renderOverlay={(item) => (
          <div className="flex w-[28rem] max-w-[90vw] items-center gap-3 border border-primary bg-surface px-3 py-2 shadow-pop">
            <span className="font-mono text-[12px] text-neutral">{item.reference}</span>
            <span className="truncate text-[13px] font-medium">{item.title}</span>
          </div>
        )}
      >
        <div className="grid gap-4">
          {lanes.map((lane) => {
            const sprint = lane.sprint;
            return (
              <Section
                key={lane.id}
                lane={lane}
                title={sprint ? sprint.name : "Backlog"}
                empty={sprint ? "Drag tickets here to plan this sprint." : plan.backlog.length === 0 ? "The backlog is empty." : "No tickets match these filters."}
                description={
                  sprint ? (
                    <>
                      <span className="flex flex-wrap items-center gap-2 text-[12px] text-neutral">
                        <Badge tone={statusTone(sprint.status === "ACTIVE" ? "ACTIVE" : "TODO")}>{labelize(sprint.status)}</Badge>
                        {sprint.startsOn || sprint.endsOn ? `${sprint.startsOn ? formatDate(sprint.startsOn) : "No start"} to ${sprint.endsOn ? formatDate(sprint.endsOn) : "no end"}` : "No dates yet"}
                      </span>
                      {sprint.goal ? <span className="max-w-2xl text-[12px] text-neutral">{sprint.goal}</span> : null}
                    </>
                  ) : null
                }
                actions={
                  sprint && plan.canManage ? (
                    <>
                      <Button type="button" variant="ghost" aria-label={`Edit ${sprint.name}`} onClick={() => setSprintForm(sprint)}>
                        Edit
                      </Button>
                      {sprint.status === "PLANNED" ? (
                        <>
                          <Button type="button" variant="secondary" aria-label={`Start ${sprint.name}`} disabled={active !== undefined} title={active ? "Complete the active sprint first." : undefined} onClick={() => setStarting(sprint)}>
                            Start sprint
                          </Button>
                          <Button type="button" variant="ghost" aria-label={`Delete ${sprint.name}`} onClick={() => setDeleting(sprint)}>
                            Delete
                          </Button>
                        </>
                      ) : (
                        <Button type="button" variant="secondary" aria-label={`Complete ${sprint.name}`} onClick={() => setCompleting(sprint)}>
                          Complete sprint
                        </Button>
                      )}
                    </>
                  ) : null
                }
              >
                {lane.items.map((item, index) => (
                  <Row
                    key={item.id}
                    item={item}
                    laneId={lane.id}
                    density={density}
                    checked={checked.has(item.id)}
                    selected={item.id === openId}
                    draggable={canEditItem(profile, item)}
                    first={index === 0}
                    last={index === lane.items.length - 1}
                    targets={targets}
                    onCheck={check}
                    onOpen={onOpen}
                    onTarget={(target, sprintId) => toLane(target, sprintId ?? "backlog", {})}
                    onShift={shift}
                  />
                ))}
              </Section>
            );
          })}
        </div>
      </DndLanes>
      {plan.backlogTruncated ? <p role="status" className="text-[13px] text-amber-ink">The backlog shows the first 500 tickets. Use the filters to narrow it down.</p> : null}

      {plan.history.length > 0 ? (
        <details className="border border-line">
          <summary className="cursor-pointer px-3 py-2 text-[13px] font-semibold">Finished sprints ({plan.history.length})</summary>
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">Finished sprints</caption>
            <thead>
              <tr className="border-y border-line text-neutral">
                <th scope="col" className="px-3 py-2 font-medium">Sprint</th>
                <th scope="col" className="px-3 py-2 font-medium">Finished</th>
                <th scope="col" className="px-3 py-2 font-medium">Done</th>
                <th scope="col" className="px-3 py-2 font-medium">Carried over</th>
                <th scope="col" className="px-3 py-2 font-medium">Points done</th>
              </tr>
            </thead>
            <tbody>
              {plan.history.map((sprint) => (
                <tr key={sprint.id} className="border-t border-line">
                  <th scope="row" className="px-3 py-2 font-medium">{sprint.name}</th>
                  <td className="px-3 py-2">{sprint.completedAt ? formatDate(sprint.completedAt) : ""}</td>
                  <td className="px-3 py-2">{sprint.completedCount ?? 0} of {sprint.committedCount ?? 0}</td>
                  <td className="px-3 py-2">{sprint.carriedCount ?? 0}</td>
                  <td className="px-3 py-2">{sprint.completedComplexity ?? 0} of {sprint.committedComplexity ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}

      <SprintFormDialog projectId={projectId} sprint={sprintForm === "new" ? null : sprintForm} open={sprintForm !== null} onClose={() => setSprintForm(null)} />
      <StartSprintDialog projectId={projectId} sprint={starting} count={starting?.items.length ?? 0} onClose={() => setStarting(null)} />
      <CompleteSprintDialog
        projectId={projectId}
        sprint={completing}
        doneCount={completing ? totals(completing.items).doneCount : 0}
        openCount={completing ? completing.items.length - totals(completing.items).doneCount : 0}
        planned={plan.sprints.filter((sprint) => sprint.status === "PLANNED")}
        onClose={() => setCompleting(null)}
      />
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? "sprint"}?`}
        description="Its tickets go back to the backlog. The history of each ticket keeps the move."
        confirmLabel="Delete sprint"
        busy={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  );
}
