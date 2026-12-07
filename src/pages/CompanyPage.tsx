import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Empty, Field, Panel, SelectField } from "../components/ui";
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
    mutationFn: (body: Record<string, string>) =>
      apiRequest("/departments", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the department."),
  });
  const createTeam = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/teams", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the team."),
  });

  function onDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createDepartment.mutate({
      name: String(form.get("name")),
      code: String(form.get("code")),
      description: String(form.get("description") ?? ""),
    });
    event.currentTarget.reset();
  }

  function onTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createTeam.mutate({
      name: String(form.get("name")),
      departmentId: String(form.get("departmentId")),
      description: String(form.get("description") ?? ""),
    });
    event.currentTarget.reset();
  }

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-[28px] font-semibold">Company</h1>
        <p className="mt-1 text-[14px] text-neutral">Departments and teams for Solektra Rwanda.</p>
      </header>
      <Panel title="Departments">
        {departments.data?.data.length === 0 ? <Empty>No departments yet.</Empty> : null}
        <ul className="divide-y divide-line">
          {departments.data?.data.map((department) => (
            <li key={department.id} className="flex items-center justify-between py-3 text-[14px]">
              <div>
                <p className="font-medium">{department.name}</p>
                <p className="font-mono text-[12px] text-neutral">{department.code}</p>
              </div>
              <p className="text-[13px] text-neutral">
                {department._count.memberships} people · {department._count.teams} teams
              </p>
            </li>
          ))}
        </ul>
      </Panel>
      {can(profile, "departments.manage") ? (
        <Panel title="Add a department">
          <form onSubmit={onDepartment} className="grid gap-4 md:grid-cols-3">
            <Field label="Name" name="name" required />
            <Field label="Code" name="code" required />
            <Field label="Description" name="description" />
            <Button type="submit">Create department</Button>
          </form>
        </Panel>
      ) : null}
      {can(profile, "teams.view") ? (
        <Panel title="Teams">
          {teams.data?.data.length === 0 ? <Empty>No teams yet.</Empty> : null}
          <ul className="divide-y divide-line">
            {teams.data?.data.map((team) => (
              <li key={team.id} className="flex items-center justify-between py-3 text-[14px]">
                <div>
                  <p className="font-medium">{team.name}</p>
                  <p className="text-[13px] text-neutral">{team.department.name}</p>
                </div>
                <p className="text-[13px] text-neutral">{team._count.memberships} people</p>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {can(profile, "teams.manage") ? (
        <Panel title="Add a team">
          <form onSubmit={onTeam} className="grid gap-4 md:grid-cols-2">
            <Field label="Name" name="name" required />
            <SelectField label="Department" name="departmentId" required>
              {departments.data?.data.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </SelectField>
            <Field label="Description" name="description" />
            <Button type="submit">Create team</Button>
          </form>
        </Panel>
      ) : null}
      {error ? <p className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}
