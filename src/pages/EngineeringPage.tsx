import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Empty, Field, Panel, SelectField } from "../components/ui";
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

export function EngineeringPage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState("");
  const [error, setError] = useState("");
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/engineering/projects"),
  });
  const work = useQuery({
    queryKey: ["work", projectId],
    queryFn: () => apiRequest<WorkItem[]>(`/engineering/work${projectId ? `?projectId=${projectId}` : ""}`),
  });
  const departments = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/departments"),
  });

  const createProject = useMutation({
    mutationFn: (body: Record<string, string>) =>
      apiRequest("/engineering/projects", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the project."),
  });
  const createWork = useMutation({
    mutationFn: (body: Record<string, string>) =>
      apiRequest("/engineering/work", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["work"] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the work item."),
  });
  const updateWork = useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      apiRequest(`/engineering/work/${input.id}`, { method: "PATCH", body: JSON.stringify({ status: input.status }) }),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ["work"] }),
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
    event.currentTarget.reset();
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
    event.currentTarget.reset();
  }

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-[28px] font-semibold">Engineering</h1>
        <p className="mt-1 text-[14px] text-neutral">Projects, tasks, bugs, and backlog.</p>
      </header>
      {error ? <p className="text-[13px] text-danger">{error}</p> : null}
      <Panel title="Projects">
        {projects.data?.data.length === 0 ? <Empty>No projects yet. Create one to start tracking work.</Empty> : null}
        <ul className="divide-y divide-line">
          {projects.data?.data.map((project) => (
            <li key={project.id} className="flex items-center justify-between py-3 text-[14px]">
              <button type="button" className="text-left" onClick={() => setProjectId(project.id)}>
                <p className="font-medium">
                  {project.name} <span className="font-mono text-[12px] text-neutral">{project.key}</span>
                </p>
                <p className="text-[13px] text-neutral">
                  {project.department.name} · {project.owner.firstName} {project.owner.lastName}
                </p>
              </button>
              <p className="text-[13px] text-neutral">
                {project.status} · {project._count.items} items
              </p>
            </li>
          ))}
        </ul>
      </Panel>
      {can(profile, "projects.create") ? (
      <Panel title="Add a project">
        <form onSubmit={onProject} className="grid gap-4 md:grid-cols-3">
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
          <Button type="submit">Create project</Button>
        </form>
      </Panel>
      ) : null}
      <Panel title={projectId ? "Project work" : "All visible work"}>
        {work.data?.data.length === 0 ? <Empty>No work items yet.</Empty> : null}
        <ul className="divide-y divide-line">
          {work.data?.data.map((item) => (
            <li key={item.id} className="grid gap-2 py-3 text-[14px] md:grid-cols-[1fr_auto]">
              <div>
                <p className="font-medium">
                  <span className="font-mono text-[12px] text-neutral">{item.reference}</span> {item.title}
                </p>
                <p className="text-[13px] text-neutral">
                  {item.kind} · {item.priority}
                  {item.assignee ? ` · ${item.assignee.firstName} ${item.assignee.lastName}` : " · Unassigned"}
                </p>
              </div>
              <SelectField label="Status" value={item.status} onChange={(event) => updateWork.mutate({ id: item.id, status: event.target.value })}>
                {(item.kind === "BUG"
                  ? ["REPORTED", "CONFIRMED", "IN_PROGRESS", "IN_REVIEW", "RESOLVED", "CLOSED", "BLOCKED"]
                  : TASK_STATUSES
                ).map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </SelectField>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Add work">
        <form onSubmit={onWork} className="grid gap-4 md:grid-cols-2">
          <SelectField label="Project" name="projectId" required defaultValue={projectId}>
            {projects.data?.data.map((project) => (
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
          <Button type="submit">Create work item</Button>
        </form>
      </Panel>
    </div>
  );
}
