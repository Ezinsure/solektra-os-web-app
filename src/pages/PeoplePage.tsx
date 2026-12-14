import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Tabs } from "../components/Tabs";
import { Delivery } from "../features/insights/Delivery";
import { toast } from "../components/toast";
import { Badge, Button, DataTable, PageHeader, statusTone } from "../components/ui";
import { errorMessage, PersonDialog, type PersonRow } from "../features/admin/PersonDialog";
import { apiRequest } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

type Pending = { kind: "deactivate" | "delete"; person: PersonRow } | null;

export function PeoplePage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  /** `undefined` closed, `null` adding someone new, a row means editing that person. */
  const [editing, setEditing] = useState<PersonRow | null | undefined>(undefined);
  const [pending, setPending] = useState<Pending>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const users = useQuery({
    queryKey: ["users", search],
    queryFn: () => apiRequest<PersonRow[]>(`/users?search=${encodeURIComponent(search)}&limit=100`),
  });
  const canEdit = can(profile, "users.update");
  const canToggle = can(profile, "users.deactivate");
  const canDelete = can(profile, "users.delete");
  const isPlatformAdmin = profile?.roles.some((role) => role.key === "platform_admin") ?? false;
  // Administrators see their departments. A team lead sees the people on the teams they lead.
  const canSeeDelivery = can(profile, "performance.view") || (profile?.roles.some((role) => role.key === "team_lead") ?? false);
  const [view, setView] = useState("directory");

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["users"] });
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      editing ? apiRequest(`/users/${editing.id}`, { method: "PATCH", body: JSON.stringify(body) }) : apiRequest("/users", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      setEditing(undefined);
      toast(editing ? "Changes saved." : result.message);
      refresh();
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
    onError: (caught) => {
      const message = errorMessage(caught, "Could not save the person.");
      setError(message);
      toast(message, "error");
    },
  });
  const act = useMutation({
    mutationFn: async (action: { kind: "deactivate" | "reactivate" | "delete"; person: PersonRow }) => {
      const path = `/users/${action.person.id}`;
      return action.kind === "delete" ? apiRequest(path, { method: "DELETE" }) : apiRequest(`${path}/${action.kind}`, { method: "POST" });
    },
    onSuccess: (result) => {
      setPending(null);
      toast(result.message);
      refresh();
    },
    onError: (caught) => {
      setPending(null);
      toast(errorMessage(caught, "That did not work."), "error");
    },
  });

  const rows = users.data?.data ?? [];
  const showActions = canEdit || canToggle || canDelete;

  const directory = (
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
            render: (user) => [...new Set(user.roleAssignments.map((item) => item.role.name))].join(", ") || "—",
          },
          {
            key: "status",
            header: "Status",
            sortable: true,
            sortValue: (user) => user.status,
            render: (user) => <Badge tone={statusTone(user.status)}>{user.status}</Badge>,
          },
          ...(showActions
            ? [
                {
                  key: "actions",
                  header: "Actions",
                  render: (user: PersonRow) => {
                    const own = user.id === profile?.id;
                    const name = `${user.firstName} ${user.lastName}`;
                    return (
                      <span className="flex flex-wrap gap-1">
                        {canEdit ? (
                          <Button type="button" variant="ghost" aria-label={`Edit ${name}`} onClick={() => { setError(""); setEditing(user); }}>
                            Edit
                          </Button>
                        ) : null}
                        {canToggle && !own ? (
                          user.status === "ACTIVE" ? (
                            <Button type="button" variant="ghost" aria-label={`Deactivate ${name}`} onClick={() => setPending({ kind: "deactivate", person: user })}>
                              Deactivate
                            </Button>
                          ) : (
                            <Button type="button" variant="ghost" aria-label={`Reactivate ${name}`} onClick={() => act.mutate({ kind: "reactivate", person: user })}>
                              Reactivate
                            </Button>
                          )
                        ) : null}
                        {canDelete && !own ? (
                          <Button type="button" variant="ghost" aria-label={`Delete ${name}`} onClick={() => setPending({ kind: "delete", person: user })}>
                            Delete
                          </Button>
                        ) : null}
                      </span>
                    );
                  },
                },
              ]
            : []),
        ]}
      />
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title="People"
        description="Accounts, departments, and access."
        action={
          can(profile, "users.create") ? (
            <Button
              type="button"
              onClick={() => {
                setError("");
                setEditing(null);
              }}
            >
              Add person
            </Button>
          ) : null
        }
      />
      {canSeeDelivery ? (
        <Tabs label="People views" tabs={[{ id: "directory", label: "Directory" }, { id: "delivery", label: "Delivery" }]} active={view} onChange={setView}>
          {view === "delivery" ? <Delivery /> : directory}
        </Tabs>
      ) : (
        directory
      )}
      {editing !== undefined ? (
        <PersonDialog
          open
          person={editing}
          canAssignPlatformAdmin={isPlatformAdmin}
          onClose={() => setEditing(undefined)}
          onSave={(body) => save.mutate(body)}
          saving={save.isPending}
          error={error}
        />
      ) : null}
      <ConfirmDialog
        open={pending?.kind === "deactivate"}
        title={`Deactivate ${pending?.person.firstName ?? ""} ${pending?.person.lastName ?? ""}?`}
        description="They are signed out and cannot sign in until you reactivate the account. Their work, comments, and history stay."
        confirmLabel="Deactivate"
        busy={act.isPending}
        busyLabel="Deactivating"
        onCancel={() => setPending(null)}
        onConfirm={() => pending && act.mutate({ kind: "deactivate", person: pending.person })}
      />
      <ConfirmDialog
        open={pending?.kind === "delete"}
        title={`Delete ${pending?.person.firstName ?? ""} ${pending?.person.lastName ?? ""}?`}
        description="This permanently removes the account. It only works for someone with no work, comments, meetings, or other history. Otherwise deactivate the account."
        confirmLabel="Delete permanently"
        busy={act.isPending}
        busyLabel="Deleting"
        onCancel={() => setPending(null)}
        onConfirm={() => pending && act.mutate({ kind: "delete", person: pending.person })}
      />
    </div>
  );
}
