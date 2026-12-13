import { FormEvent, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Progress } from "../components/Progress";
import { Tabs } from "../components/Tabs";
import { SidePanel } from "../components/SidePanel";
import { usePageDetail } from "../components/Shell";
import { toast } from "../components/toast";
import { Badge, Button, DataTable, Empty, Field, Modal, PageHeader, SelectField, statusTone, TextareaField } from "../components/ui";
import { AssigneePicker } from "../features/engineering/AssigneePicker";
import { BlockDialog } from "../features/engineering/BlockDialog";
import { canEditItem } from "../features/engineering/permissions";
import { EditProjectDialog, MembersDialog } from "../features/engineering/ProjectDialogs";
import { assignableQuery, projectQuery } from "../features/engineering/queries";
import { BoardView } from "../features/engineering/planning/BoardView";
import { FilterBar } from "../features/engineering/planning/FilterBar";
import { PlanningView } from "../features/engineering/planning/PlanningView";
import { ProjectOverview } from "../features/insights/ProjectOverview";
import type { ViewFilters } from "../features/engineering/planning/types";
import { TicketDetail } from "../features/engineering/TicketDetail";
import { useWorkUpdate } from "../features/engineering/useWorkUpdate";
import { fullName, labelize, PRIORITIES, statusesFor, type WorkItem } from "../lib/engineering";
import { formatDate } from "../lib/format";
import { useServerTable } from "../lib/useServerTable";
import { apiRequest, ApiError, fieldError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

type ProjectView = "list" | "board" | "backlog" | "overview";
const VIEWS: ProjectView[] = ["list", "board", "backlog", "overview"];
const FILTERS = { Kind: "kind", Priority: "priority", Status: "status" };
const SORTS = { reference: "number" };
const selectClass = "rounded-control border border-line bg-surface px-2 py-1 text-[13px]";

export function ProjectPage() {
  const { projectId = "" } = useParams();
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [workOpen, setWorkOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [error, setError] = useState("");
  const [blocking, setBlocking] = useState<WorkItem | null>(null);
  const table = useServerTable({ filterParams: FILTERS, sortParams: SORTS });
  const openTicket = searchParams.get("ticket");
  const requestedView = searchParams.get("view");
  const view: ProjectView = VIEWS.includes(requestedView as ProjectView) ? (requestedView as ProjectView) : "list";
  const [filters, setFilters] = useState<ViewFilters>({});

  function setView(next: ProjectView) {
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next === "list") params.delete("view");
        else params.set("view", next);
        return params;
      },
      { replace: true },
    );
  }
  const { update, conflictDialog } = useWorkUpdate(projectId);

  const project = useQuery(projectQuery(projectId));
  usePageDetail(project.data?.data.name ?? null);
  const work = useQuery({
    queryKey: ["work", projectId, table.query],
    enabled: Boolean(projectId) && can(profile, "tasks.view") && project.isSuccess,
    queryFn: () => apiRequest<WorkItem[]>(`/engineering/work?projectId=${projectId}&${table.query}`),
    placeholderData: keepPreviousData,
  });
  const canAssign = can(profile, "tasks.assign");
  const people = useQuery(assignableQuery(projectId, project.isSuccess && canAssign));
  const assignees = people.data?.data ?? [];

  function showTicket(id: string | null) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set("ticket", id);
      else next.delete("ticket");
      return next;
    });
  }

  const createWork = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/engineering/work", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setWorkOpen(false);
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["work", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["project", projectId], exact: true });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["insights", "overview", projectId] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the work item."),
  });

  function onWork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const assigneeId = String(form.get("assigneeId") ?? "");
    createWork.mutate({
      projectId,
      kind: String(form.get("kind")),
      title: String(form.get("title")),
      description: String(form.get("description") ?? ""),
      priority: String(form.get("priority")),
      ...(assigneeId ? { assigneeId } : {}),
    });
  }

  function changeStatus(item: WorkItem, status: string) {
    if (status === "BLOCKED") setBlocking(item);
    else update({ item, patch: { status } });
  }

  if (project.isError) {
    const missing = project.error instanceof ApiError && project.error.status === 404;
    return (
      <div className="grid gap-4">
        <PageHeader
          title={missing ? "Project not found" : "Could not load the project"}
          description={missing ? "This project is not in your workspace." : "Check your connection and try again."}
        />
        <Link to="/engineering" className="text-[13px] font-medium text-primary">
          Back to engineering
        </Link>
      </div>
    );
  }

  const detail = project.data?.data;
  const filtered = table.search !== "" || Object.keys(table.filters).length > 0;
  const openItem = work.data?.data.find((item) => item.id === openTicket);

  return (
    <div className="grid gap-6">
      <PageHeader
        title={detail?.name ?? "Project"}
        description={detail ? `${detail.key} · ${detail.department.name} · ${fullName(detail.owner)}` : "Loading project"}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {detail ? <Badge tone={statusTone(detail.status)}>{labelize(detail.status)}</Badge> : null}
            {detail?.canManageMembers ? (
              <Button type="button" variant="secondary" onClick={() => setMembersOpen(true)}>
                Members
              </Button>
            ) : null}
            {detail?.canUpdate ? (
              <Button type="button" variant="secondary" onClick={() => setEditOpen(true)}>
                Edit project
              </Button>
            ) : null}
            {can(profile, "tasks.create") || can(profile, "bugs.create") ? (
              <Button type="button" onClick={() => setWorkOpen(true)}>
                Add work
              </Button>
            ) : null}
          </div>
        }
      />
      {detail ? (
        <div className="grid gap-3 border-y border-line py-3">
          {detail.description ? <p className="max-w-3xl whitespace-pre-wrap text-[14px]">{detail.description}</p> : null}
          <dl className="flex flex-wrap items-center gap-x-8 gap-y-3 text-[13px]">
            <div>
              <dt className="text-neutral">Progress</dt>
              <dd className="mt-1">
                <Progress value={detail.progress} label={`Progress of ${detail.name}`} />
              </dd>
            </div>
            <div>
              <dt className="text-neutral">Open</dt>
              <dd className="mt-1 font-medium">{detail.openCount}</dd>
            </div>
            <div>
              <dt className="text-neutral">Done</dt>
              <dd className="mt-1 font-medium">{detail.doneCount}</dd>
            </div>
            <div>
              <dt className="text-neutral">Blocked</dt>
              <dd className={`mt-1 font-medium ${detail.blockedCount > 0 ? "text-danger" : ""}`}>{detail.blockedCount}</dd>
            </div>
            <div>
              <dt className="text-neutral">Overdue</dt>
              <dd className={`mt-1 font-medium ${detail.overdueCount > 0 ? "text-danger" : ""}`}>{detail.overdueCount}</dd>
            </div>
            {detail.targetDate ? (
              <div>
                <dt className="text-neutral">Target date</dt>
                <dd className="mt-1 font-medium">{formatDate(detail.targetDate)}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
      {can(profile, "tasks.view") ? (
        <Tabs
          label="Ways to view the work"
          active={view}
          onChange={(id) => setView(id as ProjectView)}
          tabs={[
            { id: "list", label: "List" },
            { id: "board", label: "Board" },
            { id: "backlog", label: "Backlog and sprints" },
            { id: "overview", label: "Overview" },
          ]}
        >
          {view === "overview" ? (
            <ProjectOverview projectId={projectId} onOpen={showTicket} />
          ) : view !== "list" ? (
            <div className="grid gap-4">
              <FilterBar projectId={projectId} filters={filters} onChange={setFilters} people={assignees} />
              {view === "board" ? (
                <BoardView projectId={projectId} filters={filters} openId={openTicket} onOpen={showTicket} onPlan={() => setView("backlog")} />
              ) : (
                <PlanningView projectId={projectId} filters={filters} openId={openTicket} onOpen={showTicket} onAddWork={() => setWorkOpen(true)} people={assignees} />
              )}
            </div>
          ) : (
        <DataTable
          rows={work.data?.data ?? []}
          loading={work.isPending}
          empty={filtered ? "No work matches these filters." : "No work in this project yet. Add work to get started."}
          caption="Project work"
          rowKey={(item) => item.id}
          selectedKey={openTicket ?? undefined}
          server={table.server(work.data?.pagination?.total ?? 0)}
          filters={[
            { label: "Kind", options: ["TASK", "BUG"] },
            { label: "Priority", options: PRIORITIES },
            { label: "Status", options: [...new Set([...statusesFor("TASK"), ...statusesFor("BUG")])] },
          ]}
          columns={[
            { key: "reference", header: "Reference", sortable: true, render: (item) => <span className="font-mono text-[12px]">{item.reference}</span> },
            {
              key: "title",
              header: "Title",
              sortable: true,
              render: (item) => (
                <button type="button" onClick={() => showTicket(item.id)} className="text-left font-medium text-primary hover:underline" aria-label={`Open ${item.reference}: ${item.title}`}>
                  {item.title}
                </button>
              ),
            },
            { key: "kind", header: "Kind", render: (item) => labelize(item.kind) },
            {
              key: "priority",
              header: "Priority",
              sortable: true,
              render: (item) =>
                canEditItem(profile, item) ? (
                  <select aria-label={`Priority for ${item.reference}`} value={item.priority} onChange={(event) => update({ item, patch: { priority: event.target.value } })} className={selectClass}>
                    {PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {labelize(priority)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Badge tone={statusTone(item.priority)}>{labelize(item.priority)}</Badge>
                ),
            },
            {
              key: "assignee",
              header: "Assignee",
              render: (item) => (
                <AssigneePicker
                  label={`Assignee for ${item.reference}`}
                  people={assignees}
                  value={item.assignee}
                  editable={canAssign}
                  loading={people.isPending}
                  onChange={(person) => update({ item, patch: { assigneeId: person?.id ?? null }, assignee: person })}
                />
              ),
            },
            {
              key: "status",
              header: "Status",
              sortable: true,
              render: (item) =>
                canEditItem(profile, item) ? (
                  <select aria-label={`Status for ${item.reference}`} value={item.status} onChange={(event) => changeStatus(item, event.target.value)} className={selectClass}>
                    {statusesFor(item.kind).map((status) => (
                      <option key={status} value={status}>
                        {labelize(status)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Badge tone={statusTone(item.status)}>{labelize(item.status)}</Badge>
                ),
            },
          ]}
        />
          )}
        </Tabs>
      ) : (
        <Empty>You can open this project, but you cannot view its work.</Empty>
      )}
      <SidePanel
        open={openTicket !== null}
        title={openItem?.reference ?? "Work item"}
        width="lg"
        onClose={() => showTicket(null)}
        actions={
          openTicket ? (
            <Link to={`/engineering/${projectId}/work/${openTicket}`} className="inline-flex items-center gap-1.5 rounded-control px-2 py-1.5 text-[13px] font-medium text-primary hover:bg-cloud">
              <ExternalLink size={14} aria-hidden="true" />
              Open full page
            </Link>
          ) : null
        }
      >
        {openTicket ? <TicketDetail projectId={projectId} workId={openTicket} layout="panel" /> : null}
      </SidePanel>
      {detail ? <EditProjectDialog project={detail} open={editOpen} onClose={() => setEditOpen(false)} /> : null}
      {detail ? <MembersDialog project={detail} open={membersOpen} onClose={() => setMembersOpen(false)} /> : null}
      <Modal open={workOpen} title="Add work" onClose={() => setWorkOpen(false)} error={error}>
        <form onSubmit={onWork} className="grid gap-4">
          <SelectField label="Kind" name="kind" defaultValue="TASK">
            <option value="TASK">Task</option>
            <option value="BUG">Bug</option>
          </SelectField>
          <Field label="Title" name="title" required maxLength={200} error={fieldError(createWork.error, "title")} />
          {canAssign ? (
            <SelectField label="Assignee" name="assigneeId" defaultValue="">
              <option value="">Unassigned</option>
              {assignees.map((person) => (
                <option key={person.id} value={person.id}>
                  {fullName(person)}
                </option>
              ))}
            </SelectField>
          ) : null}
          <SelectField label="Priority" name="priority" defaultValue="MEDIUM">
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {labelize(priority)}
              </option>
            ))}
          </SelectField>
          <TextareaField label="Description" name="description" maxLength={10000} rows={3} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setWorkOpen(false)} disabled={createWork.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={createWork.isPending} loadingLabel="Creating work">
              Create work item
            </Button>
          </div>
        </form>
      </Modal>
      <BlockDialog
        reference={blocking?.reference ?? null}
        onCancel={() => setBlocking(null)}
        onSubmit={(reason) => {
          if (blocking) update({ item: blocking, patch: { status: "BLOCKED", reason } });
          setBlocking(null);
        }}
      />
      {conflictDialog}
    </div>
  );
}
