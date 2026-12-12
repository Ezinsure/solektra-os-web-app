import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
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

interface Department {
  id: string;
  name: string;
}

export function EngineeringPage() {
  const { profile } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [projectOpen, setProjectOpen] = useState(false);
  const [error, setError] = useState("");
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/engineering/projects"),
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
      const message = caught instanceof ApiError ? caught.message : "Could not create the project.";
      setError(message);
      toast(message, "error");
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

  const projectRows = projects.data?.data ?? [];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Engineering"
        description="Choose a project to see its tasks and bugs."
        action={
          can(profile, "projects.create") ? (
            <Button type="button" onClick={() => setProjectOpen(true)}>
              Add project
            </Button>
          ) : null
        }
      />
      {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
      <DataTable
        rows={projectRows}
        loading={projects.isPending}
        empty="No projects yet. Create one to start tracking work."
        rowKey={(project) => project.id}
        onRowClick={(project) => navigate(`/engineering/${project.id}`)}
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
            <Button type="button" variant="secondary" onClick={() => setProjectOpen(false)} disabled={createProject.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={createProject.isPending}>
              {createProject.isPending ? "Creating project" : "Create project"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
