import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../components/toast";
import { Button, DataTable, Field, Modal, PageHeader, SelectField } from "../components/ui";
import { apiRequest, ApiError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface Department {
  id: string;
  name: string;
  code: string;
  description: string | null;
  _count: { memberships: number; teams: number };
}

interface Team {
  id: string;
  name: string;
  description: string | null;
  department: { name: string };
  _count: { memberships: number };
}

export function CompanyPage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [departmentOpen, setDepartmentOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [error, setError] = useState("");
  const departments = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/departments"),
  });
  const teams = useQuery({
    queryKey: ["teams"],
    queryFn: () => apiRequest<Team[]>("/teams"),
    enabled: can(profile, "teams.view"),
  });

  const createDepartment = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/departments", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setDepartmentOpen(false);
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
    onError: (caught) => {
      const message = caught instanceof ApiError ? caught.message : "Could not create the department.";
      setError(message);
      toast(message, "error");
    },
  });
  const createTeam = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/teams", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setTeamOpen(false);
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
    onError: (caught) => {
      const message = caught instanceof ApiError ? caught.message : "Could not create the team.";
      setError(message);
      toast(message, "error");
    },
  });

  function onDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createDepartment.mutate({
      name: String(form.get("name")),
      code: String(form.get("code")),
      description: String(form.get("description") ?? ""),
    });
  }

  function onTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createTeam.mutate({
      name: String(form.get("name")),
      departmentId: String(form.get("departmentId")),
      description: String(form.get("description") ?? ""),
    });
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Company"
        description="Departments and teams for Solektra Rwanda."
        action={
          <div className="flex gap-2">
            {can(profile, "teams.manage") ? (
              <Button type="button" variant="secondary" onClick={() => setTeamOpen(true)}>
                Add team
              </Button>
            ) : null}
            {can(profile, "departments.manage") ? (
              <Button type="button" onClick={() => setDepartmentOpen(true)}>
                Add department
              </Button>
            ) : null}
          </div>
        }
      />
      {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
      <DataTable
        rows={departments.data?.data ?? []}
        loading={departments.isPending}
        empty="No departments yet."
        rowKey={(department) => department.id}
        searchText={(department) => `${department.name} ${department.code}`}
        columns={[
          { key: "name", header: "Department", sortable: true, sortValue: (department) => department.name, render: (department) => <span className="font-medium">{department.name}</span> },
          { key: "code", header: "Code", sortable: true, sortValue: (department) => department.code, render: (department) => <span className="font-mono text-[12px]">{department.code}</span> },
          { key: "people", header: "People", sortable: true, sortValue: (department) => department._count.memberships, render: (department) => department._count.memberships },
          { key: "teams", header: "Teams", sortable: true, sortValue: (department) => department._count.teams, render: (department) => department._count.teams },
        ]}
      />
      {can(profile, "teams.view") ? (
        <DataTable
          rows={teams.data?.data ?? []}
          loading={teams.isPending}
          empty="No teams yet."
          rowKey={(team) => team.id}
          searchText={(team) => `${team.name} ${team.department.name}`}
          filters={[{ label: "Department", options: [...new Set((teams.data?.data ?? []).map((team) => team.department.name))], value: (team) => team.department.name }]}
          columns={[
            { key: "name", header: "Team", sortable: true, sortValue: (team) => team.name, render: (team) => <span className="font-medium">{team.name}</span> },
            { key: "department", header: "Department", sortable: true, sortValue: (team) => team.department.name, render: (team) => team.department.name },
            { key: "people", header: "People", sortable: true, sortValue: (team) => team._count.memberships, render: (team) => team._count.memberships },
          ]}
        />
      ) : null}
      <Modal open={departmentOpen} title="Add a department" onClose={() => setDepartmentOpen(false)}>
        <form onSubmit={onDepartment} className="grid gap-4">
          <Field label="Name" name="name" required />
          <Field label="Code" name="code" required />
          <Field label="Description" name="description" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDepartmentOpen(false)} disabled={createDepartment.isPending}>Cancel</Button>
            <Button type="submit" disabled={createDepartment.isPending}>{createDepartment.isPending ? "Creating department" : "Create department"}</Button>
          </div>
        </form>
      </Modal>
      <Modal open={teamOpen} title="Add a team" onClose={() => setTeamOpen(false)}>
        <form onSubmit={onTeam} className="grid gap-4">
          <Field label="Name" name="name" required />
          <SelectField label="Department" name="departmentId" required>
            {departments.data?.data.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </SelectField>
          <Field label="Description" name="description" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTeamOpen(false)} disabled={createTeam.isPending}>Cancel</Button>
            <Button type="submit" disabled={createTeam.isPending}>{createTeam.isPending ? "Creating team" : "Create team"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
