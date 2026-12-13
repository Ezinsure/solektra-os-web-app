import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Avatar } from "../../components/Avatar";
import { toast } from "../../components/toast";
import { Badge, Button, Field, Modal, SelectField, TextareaField } from "../../components/ui";
import { fullName, labelize, PROJECT_STATUSES, type Person, type ProjectDetail } from "../../lib/engineering";
import { apiRequest, ApiError, fieldError } from "../../services/api/client";
import { assignableQuery } from "./queries";

const PROJECT_PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

function useRefreshProject(projectId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["project", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["projects"] });
  };
}

export function EditProjectDialog({ project, open, onClose }: { project: ProjectDetail; open: boolean; onClose: () => void }) {
  const refresh = useRefreshProject(project.id);
  const people = useQuery(assignableQuery(project.id, open));
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (body: Record<string, string | null>) => apiRequest(`/engineering/projects/${project.id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      toast(result.message);
      refresh();
      onClose();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not save the project."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    save.mutate({
      name: text("name"),
      description: text("description"),
      status: text("status"),
      priority: text("priority"),
      ownerId: text("ownerId"),
      startDate: text("startDate") || null,
      targetDate: text("targetDate") || null,
    });
  }

  const owners: Person[] = people.data?.data ?? [];
  const ownerOptions = owners.some((person) => person.id === project.owner.id) ? owners : [project.owner, ...owners];

  return (
    <Modal open={open} title="Edit project" onClose={onClose} error={error}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Name" name="name" defaultValue={project.name} required minLength={2} maxLength={120} error={fieldError(save.error, "name")} />
        <TextareaField label="Description" name="description" defaultValue={project.description ?? ""} maxLength={10000} rows={3} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Status" name="status" defaultValue={project.status}>
            {PROJECT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {labelize(status)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Priority" name="priority" defaultValue={project.priority}>
            {PROJECT_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {labelize(priority)}
              </option>
            ))}
          </SelectField>
        </div>
        <SelectField label="Owner" name="ownerId" defaultValue={project.owner.id}>
          {ownerOptions.map((person) => (
            <option key={person.id} value={person.id}>
              {fullName(person)}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date" name="startDate" type="date" defaultValue={project.startDate?.slice(0, 10) ?? ""} error={fieldError(save.error, "startDate")} />
          <Field label="Target date" name="targetDate" type="date" defaultValue={project.targetDate?.slice(0, 10) ?? ""} error={fieldError(save.error, "targetDate")} />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} loadingLabel="Saving project">
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function MembersDialog({ project, open, onClose }: { project: ProjectDetail; open: boolean; onClose: () => void }) {
  const refresh = useRefreshProject(project.id);
  const people = useQuery(assignableQuery(project.id, open));
  const [error, setError] = useState("");
  const [picked, setPicked] = useState("");
  const memberIds = new Set(project.members.map((member) => member.user.id));
  const candidates = (people.data?.data ?? []).filter((person) => !memberIds.has(person.id));

  const add = useMutation({
    mutationFn: (userId: string) => apiRequest(`/engineering/projects/${project.id}/members`, { method: "POST", body: JSON.stringify({ userId }) }),
    onSuccess: (result) => {
      setError("");
      setPicked("");
      toast(result.message);
      refresh();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not add the member."),
  });
  const remove = useMutation({
    mutationFn: (user: Person) => apiRequest(`/engineering/projects/${project.id}/members/${user.id}`, { method: "DELETE" }),
    onSuccess: (_result, user) => {
      setError("");
      refresh();
      toast(`${fullName(user)} was removed from the project.`, "success", {
        action: { label: "Undo", onClick: () => add.mutate(user.id) },
      });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not remove the member."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (picked) add.mutate(picked);
  }

  async function saveAndClose() {
    if (picked) {
      try {
        await add.mutateAsync(picked);
      } catch {
        return;
      }
    }
    onClose();
  }

  return (
    <Modal
      open={open}
      title="Project members"
      onClose={() => void saveAndClose()}
      dirty={false}
      error={error}
      description="Members are people in the project's department. Anyone in the department can be assigned work."
    >
      <div className="grid gap-5">
        <ul className="grid" aria-label="Members">
          {project.members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
              <span className="flex min-w-0 items-center gap-2 text-[14px]">
                <Avatar firstName={member.user.firstName} lastName={member.user.lastName} id={member.user.id} size="sm" />
                <span className="truncate">{fullName(member.user)}</span>
                {member.role === "OWNER" ? <Badge tone="primary">Owner</Badge> : null}
              </span>
              {member.role === "OWNER" ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Remove ${fullName(member.user)}`}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(member.user)}
                  className="px-2 py-1 text-[12px]"
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={submit} className="flex items-end gap-2 border-t border-line pt-4">
          <div className="min-w-0 flex-1">
            <SelectField label="Add a member" name="userId" value={picked} onChange={(event) => setPicked(event.target.value)} disabled={candidates.length === 0}>
              <option value="">{candidates.length === 0 ? "Everyone in the department is a member" : "Choose a person"}</option>
              {candidates.map((person) => (
                <option key={person.id} value={person.id}>
                  {fullName(person)}
                </option>
              ))}
            </SelectField>
          </div>
          <Button type="submit" loading={add.isPending} loadingLabel="Adding member" disabled={candidates.length === 0 || picked === ""}>
            Add
          </Button>
        </form>
        <div className="flex justify-end">
          <Button type="button" onClick={() => void saveAndClose()} loading={add.isPending} loadingLabel="Saving">
            Save
          </Button>
        </div>
      </div>
    </Modal>
  );
}
