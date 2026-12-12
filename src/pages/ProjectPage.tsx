import { FormEvent, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { Progress } from "../components/Progress";
import { usePageDetail } from "../components/Shell";
import { toast } from "../components/toast";
import { Badge, Button, DataTable, Empty, Field, Modal, PageHeader, SelectField, statusTone, TextareaField } from "../components/ui";
import {
  labelize,
  PRIORITIES,
  statusesFor,
  type Person,
  type ProjectDetail,
  type WorkItem,
} from "../lib/engineering";
import { useServerTable } from "../lib/useServerTable";
import { apiRequest, ApiError, fieldError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

const FILTERS = { Kind: "kind", Priority: "priority", Status: "status" };
const SORTS = { reference: "number" };

interface Change {
  item: WorkItem;
  status?: string;
  assigneeId?: string | null;
  reason?: string;
}

export function ProjectPage() {
  const { projectId = "" } = useParams();
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [workOpen, setWorkOpen] = useState(false);
  const [error, setError] = useState("");
  const [blocking, setBlocking] = useState<WorkItem | null>(null);
  const table = useServerTable({ filterParams: FILTERS, sortParams: SORTS });

  const project = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => apiRequest<ProjectDetail>(`/engineering/projects/${projectId}`),
    retry: false,
  });
  usePageDetail(project.data?.data.name ?? null);
  const work = useQuery({
    queryKey: ["work", projectId, table.query],
    enabled: Boolean(projectId) && can(profile, "tasks.view") && project.isSuccess,
    queryFn: () => apiRequest<WorkItem[]>(`/engineering/work?projectId=${projectId}&${table.query}`),
    placeholderData: keepPreviousData,
  });
  const people = useQuery({
    queryKey: ["project", projectId, "assignable"],
    enabled: project.isSuccess && can(profile, "tasks.assign"),
    queryFn: () => apiRequest<Person[]>(`/engineering/projects/${projectId}/assignable`),
    staleTime: 60_000,
  });
  const assignees = people.data?.data ?? [];

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["work", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["project", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["projects"] });
  }

  const createWork = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/engineering/work", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setWorkOpen(false);
      toast(result.message);
      refresh();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the work item."),
  });

  const updateWork = useMutation({
    mutationFn: (change: Change) => {
      const body: Record<string, unknown> = { version: change.item.version };
      if (change.status) body.status = change.status;
      if (change.reason) body.reason = change.reason;
      if (change.assigneeId !== undefined) body.assigneeId = change.assigneeId;
      return apiRequest(`/engineering/work/${change.item.id}`, { method: "PATCH", body: JSON.stringify(body) });
    },
    onSuccess: (result) => {
      setBlocking(null);
      toast(result.message);
      refresh();
    },
    onError: (caught) => {
      setBlocking(null);
      if (caught instanceof ApiError && caught.code === "VERSION_CONFLICT") {
        toast("Someone else changed this work item. The latest version is shown.", "warning");
        refresh();
        return;
      }
      toast(caught instanceof ApiError ? caught.message : "Could not update the work item.", "error");
      refresh();
    },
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

  function onBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blocking) return;
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
    updateWork.mutate({ item: blocking, status: "BLOCKED", reason });
  }

  function changeStatus(item: WorkItem, status: string) {
    if (status === "BLOCKED") setBlocking(item);
    else updateWork.mutate({ item, status });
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
  const canAssign = can(profile, "tasks.assign");
  const canUpdate = can(profile, "tasks.update") || can(profile, "bugs.update") || canAssign;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={detail?.name ?? "Project"}
        description={detail ? `${detail.key} · ${detail.department.name} · ${detail.owner.firstName} ${detail.owner.lastName}` : "Loading project"}
        action={
          <div className="flex items-center gap-2">
            {detail ? <Badge tone={statusTone(detail.status)}>{labelize(detail.status)}</Badge> : null}
            {can(profile, "tasks.create") || can(profile, "bugs.create") ? (
              <Button type="button" onClick={() => setWorkOpen(true)}>
                Add work
              </Button>
            ) : null}
          </div>
        }
      />
      {detail ? (
        <dl className="flex flex-wrap items-center gap-x-8 gap-y-2 border-y border-line py-3 text-[13px]">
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
            <dd className="mt-1 font-medium">{detail.blockedCount}</dd>
          </div>
          <div>
            <dt className="text-neutral">Overdue</dt>
            <dd className="mt-1 font-medium">{detail.overdueCount}</dd>
          </div>
        </dl>
      ) : null}
      {can(profile, "tasks.view") ? (
        <DataTable
          rows={work.data?.data ?? []}
          loading={work.isPending}
          empty={filtered ? "No work matches these filters." : "No work in this project yet. Add work to get started."}
          caption="Project work"
          rowKey={(item) => item.id}
          server={table.server(work.data?.pagination?.total ?? 0)}
          filters={[
            { label: "Kind", options: ["TASK", "BUG"] },
            { label: "Priority", options: PRIORITIES },
            { label: "Status", options: [...new Set([...statusesFor("TASK"), ...statusesFor("BUG")])] },
          ]}
          columns={[
            { key: "reference", header: "Reference", sortable: true, render: (item) => <span className="font-mono text-[12px]">{item.reference}</span> },
            { key: "title", header: "Title", sortable: true, render: (item) => <span className="font-medium">{item.title}</span> },
            { key: "kind", header: "Kind", render: (item) => labelize(item.kind) },
            { key: "priority", header: "Priority", sortable: true, render: (item) => <Badge tone={statusTone(item.priority)}>{labelize(item.priority)}</Badge> },
            {
              key: "assignee",
              header: "Assignee",
              render: (item) =>
                canAssign ? (
                  <select
                    aria-label={`Assignee for ${item.reference}`}
                    value={item.assignee?.id ?? ""}
                    onChange={(event) => updateWork.mutate({ item, assigneeId: event.target.value || null })}
                    className="max-w-44 rounded-control border border-line bg-surface px-2 py-1 text-[13px]"
                  >
                    <option value="">Unassigned</option>
                    {assignees.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.firstName} {person.lastName}
                      </option>
                    ))}
                  </select>
                ) : item.assignee ? (
                  `${item.assignee.firstName} ${item.assignee.lastName}`
                ) : (
                  <span className="text-neutral">Unassigned</span>
                ),
            },
            {
              key: "status",
              header: "Status",
              sortable: true,
              render: (item) =>
                canUpdate ? (
                  <select
                    aria-label={`Status for ${item.reference}`}
                    value={item.status}
                    onChange={(event) => changeStatus(item, event.target.value)}
                    className="rounded-control border border-line bg-surface px-2 py-1 text-[13px]"
                  >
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
      ) : (
        <Empty>You can open this project, but you cannot view its work.</Empty>
      )}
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
                  {person.firstName} {person.lastName}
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
      <Modal open={blocking !== null} title="Block this work" onClose={() => setBlocking(null)} description="Say why this work cannot continue. The reason is kept in its history.">
        <form onSubmit={onBlock} className="grid gap-4">
          <TextareaField label="Reason" name="reason" required minLength={3} maxLength={500} rows={3} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setBlocking(null)} disabled={updateWork.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={updateWork.isPending} loadingLabel="Blocking work">
              Mark as blocked
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
