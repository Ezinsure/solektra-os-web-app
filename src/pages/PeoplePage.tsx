import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Empty, Field, Panel, SelectField } from "../components/ui";
import { apiRequest, ApiError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface UserRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  departmentMemberships: { department: { name: string } }[];
  roleAssignments: { role: { name: string } }[];
}

interface Department {
  id: string;
  name: string;
  code: string;
}

interface Role {
  key: string;
  name: string;
}

export function PeoplePage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const users = useQuery({
    queryKey: ["users", search],
    queryFn: () => apiRequest<UserRow[]>(`/users?search=${encodeURIComponent(search)}&limit=50`),
  });
  const departments = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/departments"),
    enabled: can(profile, "users.create"),
  });
  const roles = useQuery({
    queryKey: ["roles"],
    queryFn: () => apiRequest<Role[]>("/roles"),
    enabled: can(profile, "roles.view"),
  });
  const createUser = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiRequest("/users", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the user."),
  });

  function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const departmentId = String(form.get("departmentId"));
    createUser.mutate({
      email: String(form.get("email")),
      firstName: String(form.get("firstName")),
      lastName: String(form.get("lastName")),
      password: String(form.get("password")),
      departmentIds: [departmentId],
      teamIds: [],
      roles: [{ roleKey: String(form.get("roleKey")), departmentId: String(form.get("roleKey")) === "platform_admin" ? null : departmentId }],
    });
    event.currentTarget.reset();
  }

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-[28px] font-semibold">People</h1>
        <p className="mt-1 text-[14px] text-neutral">Accounts, departments, and access.</p>
      </header>
      <Field label="Search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email" />
      <Panel title="Directory">
        {users.isPending ? <p className="text-[14px] text-neutral">Loading people</p> : null}
        {users.isError ? <p className="text-[14px] text-danger">People could not be loaded.</p> : null}
        {users.data && users.data.data.length === 0 ? <Empty>No people match this search.</Empty> : null}
        <ul className="divide-y divide-line">
          {users.data?.data.map((user) => (
            <li key={user.id} className="flex items-center justify-between gap-4 py-3 text-[14px]">
              <div>
                <p className="font-medium">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-[13px] text-neutral">{user.email}</p>
              </div>
              <div className="text-right text-[13px] text-neutral">
                <p>{user.status}</p>
                <p>{user.roleAssignments.map((assignment) => assignment.role.name).join(", ")}</p>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      {can(profile, "users.create") && can(profile, "roles.view") ? (
        <Panel title="Add a person">
          <form onSubmit={onCreate} className="grid gap-4 md:grid-cols-2">
            <Field label="First name" name="firstName" required />
            <Field label="Last name" name="lastName" required />
            <Field label="Email" name="email" type="email" required />
            <Field label="Temporary password" name="password" type="password" required minLength={10} />
            <SelectField label="Department" name="departmentId" required>
              {departments.data?.data.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Role" name="roleKey" required>
              {roles.data?.data.map((role) => (
                <option key={role.key} value={role.key}>
                  {role.name}
                </option>
              ))}
            </SelectField>
            {error ? <p className="text-[13px] text-danger md:col-span-2">{error}</p> : null}
            <Button type="submit" disabled={createUser.isPending}>
              Create account
            </Button>
          </form>
        </Panel>
      ) : null}
    </div>
  );
}
