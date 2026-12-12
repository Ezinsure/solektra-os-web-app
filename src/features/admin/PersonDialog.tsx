import { useQuery } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { Button, Field, Modal, PasswordField, SelectField } from "../../components/ui";
import { apiRequest, ApiError } from "../../services/api/client";

export interface PersonRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  departmentMemberships: { departmentId: string; department: { id: string; name: string } }[];
  teamMemberships: { teamId: string }[];
  roleAssignments: { departmentId: string | null; role: { key: string; name: string } }[];
}

interface Department {
  id: string;
  name: string;
}
interface Team {
  id: string;
  name: string;
  department: { id: string; name: string };
}

/** Team lead is not chosen here. A person becomes a team lead by being named the leader of a team. */
const ASSIGNABLE_ROLES = [
  { key: "employee", name: "Employee" },
  { key: "department_admin", name: "Department Admin" },
  { key: "platform_admin", name: "Platform Admin" },
];

function currentRole(person: PersonRow | null): string {
  const keys = person?.roleAssignments.map((assignment) => assignment.role.key) ?? [];
  if (keys.includes("platform_admin")) return "platform_admin";
  if (keys.includes("department_admin")) return "department_admin";
  return "employee";
}

/** Creates a person, or edits one when `person` is given. */
export function PersonDialog({
  open,
  person,
  canAssignPlatformAdmin,
  onClose,
  onSave,
  saving,
  error,
}: {
  open: boolean;
  person: PersonRow | null;
  canAssignPlatformAdmin: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => void;
  saving: boolean;
  error: string;
}) {
  const departments = useQuery({ queryKey: ["departments"], queryFn: () => apiRequest<Department[]>("/departments"), enabled: open });
  const teams = useQuery({ queryKey: ["teams"], queryFn: () => apiRequest<Team[]>("/teams"), enabled: open });
  const [chosenDepartments, setChosenDepartments] = useState<string[]>(() => person?.departmentMemberships.map((item) => item.departmentId) ?? []);
  const [chosenTeams, setChosenTeams] = useState<string[]>(() => person?.teamMemberships.map((item) => item.teamId) ?? []);
  const [role, setRole] = useState(() => currentRole(person));
  const [problem, setProblem] = useState("");
  const [dirty, setDirty] = useState(false);

  function toggle(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (chosenDepartments.length === 0) {
      setProblem("Choose at least one department.");
      return;
    }
    setProblem("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    onSave({
      email: String(form.get("email")),
      firstName: String(form.get("firstName")),
      lastName: String(form.get("lastName")),
      ...(password ? { password } : {}),
      departmentIds: chosenDepartments,
      teamIds: chosenTeams.filter((id) => teams.data?.data.some((team) => team.id === id && chosenDepartments.includes(team.department.id))),
      roles:
        role === "platform_admin"
          ? [{ roleKey: "platform_admin" }]
          : chosenDepartments.map((departmentId) => ({ roleKey: role, departmentId })),
    });
  }

  const roles = ASSIGNABLE_ROLES.filter((item) => item.key !== "platform_admin" || canAssignPlatformAdmin || currentRole(person) === "platform_admin");
  const visibleTeams = (teams.data?.data ?? []).filter((team) => chosenDepartments.includes(team.department.id));

  return (
    <Modal open={open} title={person ? `Edit ${person.firstName} ${person.lastName}` : "Add a person"} onClose={onClose} dirty={dirty}>
      <form onSubmit={submit} onChange={() => setDirty(true)} className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" name="firstName" required defaultValue={person?.firstName} />
          <Field label="Last name" name="lastName" required defaultValue={person?.lastName} />
        </div>
        <Field label="Email" name="email" type="email" required defaultValue={person?.email} />
        <PasswordField
          label={person ? "New password" : "Temporary password"}
          name="password"
          required={!person}
          minLength={10}
          autoComplete="new-password"
          hint={person ? "Leave empty to keep the current password. Setting one signs the person out everywhere." : undefined}
        />
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-medium">Departments</legend>
          {(departments.data?.data ?? []).map((department) => (
            <label key={department.id} className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={chosenDepartments.includes(department.id)}
                onChange={() => {
                  setChosenDepartments((current) => toggle(current, department.id));
                  setDirty(true);
                }}
              />
              {department.name}
            </label>
          ))}
        </fieldset>
        {visibleTeams.length > 0 ? (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-[13px] font-medium">Teams</legend>
            {visibleTeams.map((team) => (
              <label key={team.id} className="flex items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={chosenTeams.includes(team.id)}
                  onChange={() => {
                    setChosenTeams((current) => toggle(current, team.id));
                    setDirty(true);
                  }}
                />
                {team.name} <span className="text-neutral">({team.department.name})</span>
              </label>
            ))}
          </fieldset>
        ) : null}
        <SelectField
          label="Role"
          name="roleKey"
          value={role}
          onChange={(event) => setRole(event.target.value)}
          hint="A team lead is set by naming the person as the leader of a team, on the Company page."
        >
          {roles.map((item) => (
            <option key={item.key} value={item.key}>
              {item.name}
            </option>
          ))}
        </SelectField>
        {problem || error ? (
          <p role="alert" className="text-[13px] text-danger-ink">
            {problem || error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} loadingLabel="Saving">
            {person ? "Save changes" : "Create account"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback;
}
