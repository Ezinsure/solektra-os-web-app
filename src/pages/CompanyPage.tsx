import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { toast } from "../components/toast";
import { Button, DataTable, Field, Modal, PageHeader, SelectField } from "../components/ui";
import { errorMessage, type PersonRow } from "../features/admin/PersonDialog";
import { TeamMembersDialog } from "../features/admin/TeamMembersDialog";
import { apiRequest } from "../services/api/client";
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
  departmentId: string;
  leaderId: string | null;
  leader: { id: string; firstName: string; lastName: string } | null;
  department: { id: string; name: string };
  _count: { memberships: number };
}

/** `undefined` closed, `null` creating, a record means editing it. */
type Editing<T> = T | null | undefined;

function DepartmentDialog({ department, onClose }: { department: Department | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (body: Record<string, string>) =>
      department
        ? apiRequest(`/departments/${department.id}`, { method: "PATCH", body: JSON.stringify(body) })
        : apiRequest("/departments", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      toast(department ? "Changes saved." : result.message);
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      onClose();
    },
    onError: (caught) => {
      const message = errorMessage(caught, "Could not save the department.");
      setError(message);
      toast(message, "error");
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    save.mutate({
      name: String(form.get("name")),
      ...(department ? {} : { code: String(form.get("code")) }),
      description: String(form.get("description") ?? ""),
    });
  }
  return (
    <Modal open title={department ? `Edit ${department.name}` : "Add a department"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Name" name="name" required defaultValue={department?.name} />
        {department ? null : <Field label="Code" name="code" required />}
        <Field label="Description" name="description" defaultValue={department?.description ?? ""} />
        {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending} loadingLabel="Saving">{department ? "Save changes" : "Create department"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function TeamDialog({ team, departments, onClose }: { team: Team | null; departments: Department[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [departmentId, setDepartmentId] = useState(team?.departmentId ?? departments[0]?.id ?? "");
  const people = useQuery({ queryKey: ["users", "", "leaders"], queryFn: () => apiRequest<PersonRow[]>("/users?limit=100&status=ACTIVE") });
  const candidates = (people.data?.data ?? []).filter((person) => person.departmentMemberships.some((item) => item.departmentId === departmentId));
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      team ? apiRequest(`/teams/${team.id}`, { method: "PATCH", body: JSON.stringify(body) }) : apiRequest("/teams", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      toast(team ? "Changes saved." : result.message);
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      onClose();
    },
    onError: (caught) => {
      const message = errorMessage(caught, "Could not save the team.");
      setError(message);
      toast(message, "error");
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const leaderId = String(form.get("leaderId") ?? "") || null;
    save.mutate({
      name: String(form.get("name")),
      description: String(form.get("description") ?? ""),
      ...(team ? { leaderId } : leaderId ? { leaderId } : {}),
      ...(team ? {} : { departmentId }),
    });
  }
  return (
    <Modal open title={team ? `Edit ${team.name}` : "Add a team"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Name" name="name" required defaultValue={team?.name} />
        {team ? null : (
          <SelectField label="Department" name="departmentId" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} required>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </SelectField>
        )}
        <SelectField label="Team lead" name="leaderId" defaultValue={team?.leaderId ?? ""} hint="Each team has one leader. The leader gets the Team Lead role in the department.">
          <option value="">No leader yet</option>
          {candidates.map((person) => (
            <option key={person.id} value={person.id}>{person.firstName} {person.lastName}</option>
          ))}
        </SelectField>
        <Field label="Description" name="description" defaultValue={team?.description ?? ""} />
        {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending} loadingLabel="Saving">{team ? "Save changes" : "Create team"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function CompanyPage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [department, setDepartment] = useState<Editing<Department>>(undefined);
  const [team, setTeam] = useState<Editing<Team>>(undefined);
  const [membersTeam, setMembersTeam] = useState<Team | undefined>(undefined);
  const [removing, setRemoving] = useState<{ kind: "departments" | "teams"; id: string; name: string } | null>(null);
  const departments = useQuery({ queryKey: ["departments"], queryFn: () => apiRequest<Department[]>("/departments") });
  const teams = useQuery({ queryKey: ["teams"], queryFn: () => apiRequest<Team[]>("/teams"), enabled: can(profile, "teams.view") });
  const canManageDepartments = can(profile, "departments.manage");
  const canManageTeams = can(profile, "teams.manage");

  const remove = useMutation({
    mutationFn: (target: { kind: "departments" | "teams"; id: string }) => apiRequest(`/${target.kind}/${target.id}`, { method: "DELETE" }),
    onSuccess: (result) => {
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (caught) => toast(errorMessage(caught, "That did not work."), "error"),
    onSettled: () => setRemoving(null),
  });

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Company"
        description="Departments and teams for Solektra Rwanda."
        action={
          <div className="flex gap-2">
            {canManageTeams ? <Button type="button" variant="secondary" onClick={() => setTeam(null)}>Add team</Button> : null}
            {canManageDepartments ? <Button type="button" onClick={() => setDepartment(null)}>Add department</Button> : null}
          </div>
        }
      />
      <DataTable
        rows={departments.data?.data ?? []}
        loading={departments.isPending}
        empty="No departments yet."
        rowKey={(item) => item.id}
        searchText={(item) => `${item.name} ${item.code}`}
        columns={[
          { key: "name", header: "Department", sortable: true, sortValue: (item) => item.name, render: (item) => <span className="font-medium">{item.name}</span> },
          { key: "code", header: "Code", sortable: true, sortValue: (item) => item.code, render: (item) => <span className="font-mono text-[12px]">{item.code}</span> },
          { key: "people", header: "People", sortable: true, sortValue: (item) => item._count.memberships, render: (item) => item._count.memberships },
          { key: "teams", header: "Teams", sortable: true, sortValue: (item) => item._count.teams, render: (item) => item._count.teams },
          ...(canManageDepartments
            ? [
                {
                  key: "actions",
                  header: "Actions",
                  render: (item: Department) => (
                    <span className="flex gap-1">
                      <Button type="button" variant="ghost" aria-label={`Edit ${item.name}`} onClick={() => setDepartment(item)}>Edit</Button>
                      <Button type="button" variant="ghost" aria-label={`Delete ${item.name}`} onClick={() => setRemoving({ kind: "departments", id: item.id, name: item.name })}>Delete</Button>
                    </span>
                  ),
                },
              ]
            : []),
        ]}
      />
      {can(profile, "teams.view") ? (
        <DataTable
          rows={teams.data?.data ?? []}
          loading={teams.isPending}
          empty="No teams yet."
          rowKey={(item) => item.id}
          searchText={(item) => `${item.name} ${item.department.name}`}
          filters={[{ label: "Department", options: [...new Set((teams.data?.data ?? []).map((item) => item.department.name))], value: (item) => item.department.name }]}
          columns={[
            {
              key: "name",
              header: "Team",
              sortable: true,
              sortValue: (item) => item.name,
              render: (item) => (
                <button type="button" className="font-medium text-primary hover:underline" onClick={() => setMembersTeam(item)}>
                  {item.name}
                </button>
              ),
            },
            { key: "department", header: "Department", sortable: true, sortValue: (item) => item.department.name, render: (item) => item.department.name },
            { key: "leader", header: "Team lead", sortable: true, sortValue: (item) => (item.leader ? `${item.leader.lastName} ${item.leader.firstName}` : ""), render: (item) => (item.leader ? `${item.leader.firstName} ${item.leader.lastName}` : <span className="text-neutral">No leader yet</span>) },
            { key: "people", header: "People", sortable: true, sortValue: (item) => item._count.memberships, render: (item) => item._count.memberships },
            ...(canManageTeams
              ? [
                  {
                    key: "actions",
                    header: "Actions",
                    render: (item: Team) => (
                      <span className="flex gap-1">
                        <Button type="button" variant="ghost" aria-label={`Members of ${item.name}`} onClick={() => setMembersTeam(item)}>Members</Button>
                        <Button type="button" variant="ghost" aria-label={`Edit ${item.name}`} onClick={() => setTeam(item)}>Edit</Button>
                        <Button type="button" variant="ghost" aria-label={`Delete ${item.name}`} onClick={() => setRemoving({ kind: "teams", id: item.id, name: item.name })}>Delete</Button>
                      </span>
                    ),
                  },
                ]
              : []),
          ]}
        />
      ) : null}
      {department !== undefined ? <DepartmentDialog department={department} onClose={() => setDepartment(undefined)} /> : null}
      {team !== undefined ? <TeamDialog team={team} departments={departments.data?.data ?? []} onClose={() => setTeam(undefined)} /> : null}
      {membersTeam ? <TeamMembersDialog team={membersTeam} canManage={canManageTeams} onClose={() => setMembersTeam(undefined)} /> : null}
      <ConfirmDialog
        open={removing !== null}
        title={`Delete ${removing?.name ?? ""}?`}
        description={
          removing?.kind === "departments"
            ? "A department can only be deleted when it has no people, teams, projects, or meetings."
            : "The team's memberships are removed. People stay in the department. A team linked to meetings cannot be deleted."
        }
        confirmLabel="Delete"
        busy={remove.isPending}
        busyLabel="Deleting"
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </div>
  );
}
