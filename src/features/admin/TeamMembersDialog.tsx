import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { Avatar } from "../../components/Avatar";
import { toast } from "../../components/toast";
import { Badge, Button, Modal, SelectField } from "../../components/ui";
import { apiRequest, ApiError } from "../../services/api/client";
import { errorMessage, type PersonRow } from "./PersonDialog";

export interface TeamSummary {
  id: string;
  name: string;
  departmentId: string;
  leaderId: string | null;
  department: { id: string; name: string };
}

interface TeamMember {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  status: string;
}

interface TeamDetail extends TeamSummary {
  members: TeamMember[];
}

function nameOf(person: { firstName: string; lastName: string }) {
  return `${person.firstName} ${person.lastName}`;
}

/** Opens a team so people can be added or removed without editing each account. */
export function TeamMembersDialog({ team, canManage, onClose }: { team: TeamSummary; canManage: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const detail = useQuery({ queryKey: ["teams", team.id], queryFn: () => apiRequest<TeamDetail>(`/teams/${team.id}`) });
  const people = useQuery({
    queryKey: ["users", "", "team-members", team.departmentId],
    queryFn: () => apiRequest<PersonRow[]>("/users?limit=100&status=ACTIVE"),
    enabled: canManage,
  });

  const members = detail.data?.data.members ?? [];
  const memberIds = new Set(members.map((member) => member.id));
  const candidates = (people.data?.data ?? []).filter(
    (person) => person.departmentMemberships.some((item) => item.departmentId === team.departmentId) && !memberIds.has(person.id),
  );

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["teams"] });
    void queryClient.invalidateQueries({ queryKey: ["users"] });
  }

  const add = useMutation({
    mutationFn: (userId: string) => apiRequest(`/teams/${team.id}/members`, { method: "POST", body: JSON.stringify({ userId }) }),
    onSuccess: (result) => {
      setError("");
      toast(result.message);
      refresh();
    },
    onError: (caught) => setError(errorMessage(caught, "Could not add the member.")),
  });
  const remove = useMutation({
    mutationFn: (user: TeamMember) => apiRequest(`/teams/${team.id}/members/${user.id}`, { method: "DELETE" }),
    onSuccess: (_result, user) => {
      setError("");
      refresh();
      toast(`${nameOf(user)} was removed from the team.`, "success", {
        action: { label: "Undo", onClick: () => add.mutate(user.id) },
      });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not remove the member."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const userId = String(new FormData(event.currentTarget).get("userId") ?? "");
    if (userId) add.mutate(userId);
    event.currentTarget.reset();
  }

  return (
    <Modal
      open
      title={`${team.name} members`}
      onClose={onClose}
      error={error}
      description={`People in ${team.department.name}. The team lead stays on the team until you name someone else.`}
    >
      <div className="grid gap-5">
        {detail.isError ? (
          <p role="alert" className="text-[13px] text-danger-ink">
            The team could not be loaded. Check your connection and try again.
          </p>
        ) : null}
        {detail.isPending ? <p className="text-[13px] text-neutral">Loading</p> : null}
        <ul className="grid" aria-label="Members">
          {members.length === 0 && !detail.isPending ? <li className="py-2 text-[13px] text-neutral">No one is on this team yet.</li> : null}
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
              <span className="flex min-w-0 items-center gap-2 text-[14px]">
                <Avatar firstName={member.firstName} lastName={member.lastName} id={member.id} size="sm" />
                <span className="min-w-0 truncate">{nameOf(member)}</span>
                {team.leaderId === member.id ? <Badge tone="primary">Team lead</Badge> : null}
              </span>
              {canManage && team.leaderId !== member.id ? (
                <Button type="button" variant="ghost" aria-label={`Remove ${nameOf(member)}`} disabled={remove.isPending} onClick={() => remove.mutate(member)} className="px-2 py-1 text-[12px]">
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {canManage ? (
          <form onSubmit={submit} className="flex items-end gap-2 border-t border-line pt-4">
            <div className="min-w-0 flex-1">
              <SelectField label="Add a member" name="userId" defaultValue="" disabled={candidates.length === 0}>
                <option value="">{candidates.length === 0 ? "Everyone in the department is on this team" : "Choose a person"}</option>
                {candidates.map((person) => (
                  <option key={person.id} value={person.id}>
                    {nameOf(person)}
                  </option>
                ))}
              </SelectField>
            </div>
            <Button type="submit" loading={add.isPending} loadingLabel="Adding member" disabled={candidates.length === 0}>
              Add
            </Button>
          </form>
        ) : null}
      </div>
    </Modal>
  );
}
