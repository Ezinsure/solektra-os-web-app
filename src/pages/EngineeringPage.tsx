import { FormEvent, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Progress } from "../components/Progress";
import { toast } from "../components/toast";
import { Badge, Button, DataTable, Field, Modal, PageHeader, SelectField, statusTone } from "../components/ui";
import { labelize, PROJECT_STATUSES, type ProjectSummary } from "../lib/engineering";
import { useServerTable } from "../lib/useServerTable";
import { apiRequest, ApiError, fieldError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface Department {
  id: string;
  name: string;
}

const FILTERS = { Status: "status", Department: "departmentId" };

export function EngineeringPage() {
  const { profile } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [projectOpen, setProjectOpen] = useState(false);
  const [error, setError] = useState("");
  const table = useServerTable({ filterParams: FILTERS, defaultSort: { key: "name", direction: "asc" } });
  const projects = useQuery({
    queryKey: ["projects", table.query],
    queryFn: () => apiRequest<ProjectSummary[]>(`/engineering/projects?${table.query}`),
    placeholderData: keepPreviousData,
  });
  const departments = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/departments"),
    enabled: can(profile, "departments.view"),
  });

  const createProject = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest<{ id: string }>("/engineering/projects", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setProjectOpen(false);
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      navigate(`/engineering/${result.data.id}`);
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : "Could not create the project.");
    },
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

  const rows = projects.data?.data ?? [];
  const departmentOptions = departments.data?.data ?? [];
  const filtered = table.search !== "" || Object.keys(table.filters).length > 0;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Projects"
        description={
          (departments.data?.data.length ?? 0) > 1
            ? "Projects in the departments you belong to. Choose a project to see its tasks and bugs."
            : "Choose a project to see its tasks and bugs."
        }
        action={
          can(profile, "projects.create") ? (
            <Button type="button" onClick={() => setProjectOpen(true)}>
              Add project
            </Button>
          ) : null
        }
      />
      {projects.isError ? (
        <p role="alert" className="text-[13px] text-danger-ink">
          {projects.error instanceof ApiError ? projects.error.message : "Could not load projects."}
        </p>
      ) : null}
      <DataTable
        rows={rows}
        loading={projects.isPending}
        empty={filtered ? "No projects match these filters." : "No projects yet. Create one to start tracking work."}
        caption="Projects"
        rowKey={(project) => project.id}
        rowLabel={(project) => `Open ${project.name}`}
        onRowClick={(project) => navigate(`/engineering/${project.id}`)}
        server={table.server(projects.data?.pagination?.total ?? 0)}
        filters={[
          { label: "Status", options: PROJECT_STATUSES },
          // Only people in more than one department (or an administrator who sees them all) get a choice.
          ...(departmentOptions.length > 1 ? [{ label: "Department", options: departmentOptions.map((item) => item.id), labels: Object.fromEntries(departmentOptions.map((item) => [item.id, item.name])) }] : []),
        ]}
        columns={[
          {
            key: "name",
            header: "Project",
            sortable: true,
            render: (project) => (
              <span>
                <span className="block font-medium text-primary">{project.name}</span>
                <span className="font-mono text-[12px] text-neutral">{project.key}</span>
              </span>
            ),
          },
          { key: "department", header: "Department", render: (project) => project.department.name },
          { key: "owner", header: "Owner", render: (project) => `${project.owner.firstName} ${project.owner.lastName}` },
          {
            key: "status",
            header: "Status",
            sortable: true,
            render: (project) => <Badge tone={statusTone(project.status)}>{labelize(project.status)}</Badge>,
          },
          { key: "progress", header: "Progress", render: (project) => <Progress value={project.progress} label={`Progress of ${project.name}`} /> },
          {
            key: "open",
            header: "Open",
            render: (project) => (
              <span>
                {project.openCount}
                {project.blockedCount > 0 ? <span className="ml-2 text-[12px] text-danger-ink">{project.blockedCount} blocked</span> : null}
              </span>
            ),
          },
        ]}
      />
      <Modal open={projectOpen} title="Add a project" onClose={() => setProjectOpen(false)} error={error}>
        <form onSubmit={onProject} className="grid gap-4">
          <Field label="Name" name="name" required minLength={2} maxLength={120} error={fieldError(createProject.error, "name")} />
          <Field
            label="Key"
            name="key"
            required
            pattern="[A-Za-z][A-Za-z0-9]{1,9}"
            title="2 to 10 letters or digits, starting with a letter"
            hint="Short code used in ticket references, such as ENG-12."
            error={fieldError(createProject.error, "key")}
          />
          <SelectField label="Department" name="departmentId" required>
            {departments.data?.data.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </SelectField>
          <Field label="Description" name="description" maxLength={10000} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setProjectOpen(false)} disabled={createProject.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={createProject.isPending} loadingLabel="Creating project">
              Create project
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
