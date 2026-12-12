import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../components/toast";
import { Badge, Button, DataTable, Field, Modal, PageHeader, PasswordField, SelectField, statusTone } from "../components/ui";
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
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const users = useQuery({
    queryKey: ["users", search],
    queryFn: () => apiRequest<UserRow[]>(`/users?search=${encodeURIComponent(search)}&limit=100`),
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
    onSuccess: (result) => {
      setError("");
      setOpen(false);
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (caught) => {
      const message = caught instanceof ApiError ? caught.message : "Could not create the user.";
      setError(message);
      toast(message, "error");
    },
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
  }

  const rows = users.data?.data ?? [];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="People"
        description="Accounts, departments, and access."
        action={
          can(profile, "users.create") && can(profile, "roles.view") ? (
            <Button type="button" onClick={() => setOpen(true)}>
              Add person
            </Button>
          ) : null
        }
      />
      <DataTable
        rows={rows}
        loading={users.isPending}
        empty={users.isError ? "People could not be loaded." : "No people match this search."}
        rowKey={(user) => user.id}
        searchText={(user) => `${user.firstName} ${user.lastName} ${user.email}`}
        remoteSearch
        onSearchChange={setSearch}
        filters={[{ label: "Status", options: [...new Set(rows.map((user) => user.status))], value: (user) => user.status }]}
        columns={[
          {
            key: "name",
            header: "Name",
            sortable: true,
            sortValue: (user) => `${user.lastName} ${user.firstName}`,
            render: (user) => (
              <span>
                <span className="block font-medium">
                  {user.firstName} {user.lastName}
                </span>
                <span className="text-[12px] text-neutral">{user.email}</span>
              </span>
            ),
          },
          {
            key: "department",
            header: "Department",
            sortable: true,
            sortValue: (user) => user.departmentMemberships.map((item) => item.department.name).join(", "),
            render: (user) => user.departmentMemberships.map((item) => item.department.name).join(", ") || "—",
          },
          {
            key: "role",
            header: "Role",
            sortable: true,
            sortValue: (user) => user.roleAssignments.map((item) => item.role.name).join(", "),
            render: (user) => user.roleAssignments.map((item) => item.role.name).join(", ") || "—",
          },
          {
            key: "status",
            header: "Status",
            sortable: true,
            sortValue: (user) => user.status,
            render: (user) => <Badge tone={statusTone(user.status)}>{user.status}</Badge>,
          },
        ]}
      />
      <Modal open={open} title="Add a person" onClose={() => setOpen(false)}>
        <form onSubmit={onCreate} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" name="firstName" required />
            <Field label="Last name" name="lastName" required />
          </div>
          <Field label="Email" name="email" type="email" required />
          <PasswordField label="Temporary password" name="password" required minLength={10} autoComplete="new-password" />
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
          {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createUser.isPending}>
              {createUser.isPending ? "Creating account" : "Create account"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
