import { FormEvent, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../components/toast";
import { Badge, Button, DataTable, Field, Modal, PageHeader, SelectField, statusTone } from "../components/ui";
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
  assignee: { firstName: string; lastName: string } | null;
}

interface Department {
  id: string;
  name: string;
}

const TASK_STATUSES = ["BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", "BLOCKED"];
const BUG_STATUSES = ["REPORTED", "CONFIRMED", "IN_PROGRESS", "IN_REVIEW", "RESOLVED", "CLOSED", "BLOCKED"];

export function EngineeringPage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState("");
  const [projectOpen, setProjectOpen] = useState(false);
  const [workOpen, setWorkOpen] = useState(false);
  const [error, setError] = useState("");
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/engineering/projects"),
  });
  const work = useQuery({
    queryKey: ["work", projectId],
    queryFn: () => apiRequest<WorkItem[]>(`/engineering/work${projectId ? `?projectId=${projectId}` : ""}`),
    placeholderData: keepPreviousData,
  });
  const departments = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/departments"),
  });

  const createProject = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/engineering/projects", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setProjectOpen(false);
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (caught) => {
      const message = caught instanceof ApiError ? caught.message : "Could not create the project.";
      setError(message);
      toast(message, "error");
    },
  });
  const createWork = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/engineering/work", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setWorkOpen(false);
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["work"] });
    },
    onError: (caught) => {
      const message = caught instanceof ApiError ? caught.message : "Could not create the work item.";
      setError(message);
      toast(message, "error");
    },
  });
  const updateWork = useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      apiRequest(`/engineering/work/${input.id}`, { method: "PATCH", body: JSON.stringify({ status: input.status }) }),
    onSuccess: (result) => {
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["work"] });
    },
    onError: (caught) => toast(caught instanceof ApiError ? caught.message : "Could not update the work item.", "error"),
  });

  function onProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!profile) return;
    createProject.mutate({
      name: String(form.get("name")),
      key: String(form.get("key")),
      departmentId: String(form.get("departmentId")),
      ownerId: profile.id,
      description: String(form.get("description") ?? ""),
    });
  }

  function onWork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createWork.mutate({
      projectId: String(form.get("projectId")),
      kind: String(form.get("kind")),
      title: String(form.get("title")),
      description: String(form.get("description") ?? ""),
      priority: String(form.get("priority")),
    });
  }

  const projectRows = projects.data?.data ?? [];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Engineering"
        description="Projects, tasks, bugs, and backlog."
        action={
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => setWorkOpen(true)}>
              Add work
            </Button>
            {can(profile, "projects.create") ? (
              <Button type="button" onClick={() => setProjectOpen(true)}>
                Add project
              </Button>
            ) : null}
          </div>
        }
      />
      {error ? <p className="text-[13px] text-danger">{error}</p> : null}
      <DataTable
        rows={projectRows}
        loading={projects.isPending}
        empty="No projects yet. Create one to start tracking work."
        rowKey={(project) => project.id}
        selectedKey={projectId}
        onRowClick={(project) => setProjectId(project.id)}
        searchText={(project) => `${project.name} ${project.key} ${project.department.name}`}
        filters={[{ label: "Status", options: [...new Set(projectRows.map((project) => project.status))], value: (project) => project.status }]}
        columns={[
          {
            key: "name",
            header: "Project",
            sortable: true,
            sortValue: (project) => project.name,
            render: (project) => (
              <span>
                <span className="block font-medium text-primary">{project.name}</span>
                <span className="font-mono text-[12px] text-neutral">{project.key}</span>
              </span>
            ),
          },
          { key: "department", header: "Department", sortable: true, sortValue: (project) => project.department.name, render: (project) => project.department.name },
          {
            key: "owner",
            header: "Owner",
            sortable: true,
            sortValue: (project) => project.owner.lastName,
            render: (project) => `${project.owner.firstName} ${project.owner.lastName}`,
          },
          { key: "status", header: "Status", sortable: true, sortValue: (project) => project.status, render: (project) => <Badge tone={statusTone(project.status)}>{project.status}</Badge> },
          { key: "items", header: "Items", sortable: true, sortValue: (project) => project._count.items, render: (project) => project._count.items },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{projectRows.find((project) => project.id === projectId)?.name ?? "All work"}</h2>
        <div className="flex items-center gap-3">
          {work.isFetching ? <span className="text-[13px] text-neutral">Loading work</span> : null}
          {projectId ? (
            <Button type="button" variant="ghost" onClick={() => setProjectId("")}>
              Show all
            </Button>
          ) : null}
        </div>
      </div>
      <DataTable
        rows={work.data?.data ?? []}
        loading={work.isPending && !work.data}
        empty="No work items yet."
        rowKey={(item) => item.id}
        searchText={(item) => `${item.reference} ${item.title} ${item.kind} ${item.priority}`}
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
            render: (item) => (item.assignee ? `${item.assignee.firstName} ${item.assignee.lastName}` : "Unassigned"),
          },
          {
            key: "status",
            header: "Status",
            render: (item) => (
              <select
                aria-label={`Status for ${item.reference}`}
                value={item.status}
                onChange={(event) => updateWork.mutate({ id: item.id, status: event.target.value })}
                className="rounded-lg border border-line bg-white px-2 py-1 text-[13px]"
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
      <Modal open={projectOpen} title="Add a project" onClose={() => setProjectOpen(false)}>
        <form onSubmit={onProject} className="grid gap-4">
          <Field label="Name" name="name" required />
          <Field label="Key" name="key" required />
          <SelectField label="Department" name="departmentId" required>
            {departments.data?.data.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </SelectField>
          <Field label="Description" name="description" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setProjectOpen(false)} disabled={createProject.isPending}>Cancel</Button>
            <Button type="submit" disabled={createProject.isPending}>{createProject.isPending ? "Creating project" : "Create project"}</Button>
          </div>
        </form>
      </Modal>
      <Modal open={workOpen} title="Add work" onClose={() => setWorkOpen(false)}>
        <form onSubmit={onWork} className="grid gap-4">
          <SelectField label="Project" name="projectId" required defaultValue={projectId}>
            {projectRows.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Kind" name="kind" defaultValue="TASK">
            <option value="TASK">Task</option>
            <option value="BUG">Bug</option>
          </SelectField>
          <Field label="Title" name="title" required />
          <SelectField label="Priority" name="priority" defaultValue="MEDIUM">
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </SelectField>
          <Field label="Description" name="description" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setWorkOpen(false)} disabled={createWork.isPending}>Cancel</Button>
            <Button type="submit" disabled={createWork.isPending}>{createWork.isPending ? "Creating work" : "Create work item"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
