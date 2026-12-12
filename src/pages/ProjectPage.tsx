import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { usePageDetail } from "../components/Shell";
import { toast } from "../components/toast";
import { Badge, Button, DataTable, Empty, Field, Modal, PageHeader, SelectField, statusTone } from "../components/ui";
import { apiRequest, ApiError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface Project {
  id: string;
  key: string;
  name: string;
  status: string;
  priority: string;
  department: { id: string; name: string };
  owner: { firstName: string; lastName: string };
  _count: { items: number };
}

interface WorkItem {
  id: string;
  reference: string;
  title: string;
  kind: string;
  status: string;
  priority: string;
  assignee: { id: string; firstName: string; lastName: string } | null;
}

interface Person {
  id: string;
  firstName: string;
  lastName: string;
  status: string;
}

const TASK_STATUSES = ["BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", "BLOCKED"];
const BUG_STATUSES = ["REPORTED", "CONFIRMED", "IN_PROGRESS", "IN_REVIEW", "RESOLVED", "CLOSED", "BLOCKED"];

export function ProjectPage() {
  const { projectId = "" } = useParams();
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [workOpen, setWorkOpen] = useState(false);
  const [error, setError] = useState("");
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/engineering/projects"),
  });
  const project = projects.data?.data.find((item) => item.id === projectId);
  usePageDetail(project?.name ?? null);
  const work = useQuery({
    queryKey: ["work", projectId],
    enabled: Boolean(projectId) && can(profile, "tasks.view"),
    queryFn: () => apiRequest<WorkItem[]>(`/engineering/work?projectId=${projectId}`),
  });
  const people = useQuery({
    queryKey: ["users", "assignable"],
    enabled: can(profile, "users.view"),
    queryFn: () => apiRequest<Person[]>("/users?limit=100&status=ACTIVE"),
  });
  const assignees = (people.data?.data ?? []).filter((person) => person.status === "ACTIVE");
  if (profile && !assignees.some((person) => person.id === profile.id)) {
    assignees.unshift({ id: profile.id, firstName: profile.firstName, lastName: profile.lastName, status: "ACTIVE" });
  }

  const createWork = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/engineering/work", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setWorkOpen(false);
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["work", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (caught) => {
      const message = caught instanceof ApiError ? caught.message : "Could not create the work item.";
      setError(message);
      toast(message, "error");
    },
  });
  const updateWork = useMutation({
    mutationFn: (input: { id: string; status?: string; assigneeId?: string | null }) => {
      const body: Record<string, string | null> = {};
      if (input.status) body.status = input.status;
      if ("assigneeId" in input) body.assigneeId = input.assigneeId ?? null;
      return apiRequest(`/engineering/work/${input.id}`, { method: "PATCH", body: JSON.stringify(body) });
    },
    onSuccess: (result) => {
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["work", projectId] });
    },
    onError: (caught) => toast(caught instanceof ApiError ? caught.message : "Could not update the work item.", "error"),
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

  if (projects.isSuccess && !project) {
    return (
      <div className="grid gap-4">
        <PageHeader title="Project not found" description="This project is not in your workspace." />
        <Link to="/engineering" className="text-[13px] font-medium text-primary">
          Back to engineering
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title={project?.name ?? "Project"}
        description={project ? `${project.key} · ${project.department.name} · ${project.owner.firstName} ${project.owner.lastName}` : "Loading project"}
        action={
          <div className="flex items-center gap-2">
            {project ? <Badge tone={statusTone(project.status)}>{project.status}</Badge> : null}
            {can(profile, "tasks.create") || can(profile, "bugs.create") ? (
              <Button type="button" onClick={() => setWorkOpen(true)}>
                Add work
              </Button>
            ) : null}
          </div>
        }
      />
      {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
      {can(profile, "tasks.view") ? (
        <DataTable
          rows={work.data?.data ?? []}
          loading={work.isPending}
          empty="No work in this project yet."
          rowKey={(item) => item.id}
          searchText={(item) => `${item.reference} ${item.title} ${item.kind} ${item.priority} ${item.assignee?.firstName ?? ""} ${item.assignee?.lastName ?? ""}`}
          filters={[
            { label: "Kind", options: ["TASK", "BUG"], value: (item) => item.kind },
            { label: "Priority", options: ["CRITICAL", "HIGH", "MEDIUM", "LOW"], value: (item) => item.priority },
          ]}
          columns={[
            { key: "reference", header: "Reference", sortable: true, sortValue: (item) => item.reference, render: (item) => <span className="font-mono text-[12px]">{item.reference}</span> },
            { key: "title", header: "Title", sortable: true, sortValue: (item) => item.title, render: (item) => <span className="font-medium">{item.title}</span> },
            { key: "kind", header: "Kind", sortable: true, sortValue: (item) => item.kind, render: (item) => item.kind },
            { key: "priority", header: "Priority", sortable: true, sortValue: (item) => item.priority, render: (item) => <Badge tone={statusTone(item.priority)}>{item.priority}</Badge> },
            {
              key: "assignee",
              header: "Assignee",
              sortable: true,
              sortValue: (item) => item.assignee?.lastName ?? "",
              render: (item) => (
                <select
                  aria-label={`Assignee for ${item.reference}`}
                  value={item.assignee?.id ?? ""}
                  onChange={(event) => updateWork.mutate({ id: item.id, assigneeId: event.target.value || null })}
                  className="max-w-44 rounded-control border border-line bg-surface px-2 py-1 text-[13px]"
                >
                  <option value="">Unassigned</option>
                  {assignees.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.firstName} {person.lastName}
                    </option>
                  ))}
                </select>
              ),
            },
            {
              key: "status",
              header: "Status",
              render: (item) => (
                <select
                  aria-label={`Status for ${item.reference}`}
                  value={item.status}
                  onChange={(event) => updateWork.mutate({ id: item.id, status: event.target.value })}
                  className="rounded-control border border-line bg-surface px-2 py-1 text-[13px]"
                >
                  {(item.kind === "BUG" ? BUG_STATUSES : TASK_STATUSES).map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              ),
            },
          ]}
        />
      ) : (
        <Empty>You can open this project, but you cannot view its work.</Empty>
      )}
      <Modal open={workOpen} title="Add work" onClose={() => setWorkOpen(false)}>
        <form onSubmit={onWork} className="grid gap-4">
          <SelectField label="Kind" name="kind" defaultValue="TASK">
            <option value="TASK">Task</option>
            <option value="BUG">Bug</option>
          </SelectField>
          <Field label="Title" name="title" required />
          <SelectField label="Assignee" name="assigneeId" defaultValue="">
            <option value="">Unassigned</option>
            {assignees.map((person) => (
              <option key={person.id} value={person.id}>
                {person.firstName} {person.lastName}
              </option>
            ))}
          </SelectField>
          <SelectField label="Priority" name="priority" defaultValue="MEDIUM">
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </SelectField>
          <Field label="Description" name="description" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setWorkOpen(false)} disabled={createWork.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={createWork.isPending}>
              {createWork.isPending ? "Creating work" : "Create work item"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
