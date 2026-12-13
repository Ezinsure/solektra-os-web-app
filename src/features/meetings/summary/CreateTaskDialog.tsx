import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "../../../components/toast";
import { Button, Field, Modal, SelectField } from "../../../components/ui";
import { fullName, labelize } from "../../../lib/engineering";
import { apiRequest, ApiError } from "../../../services/api/client";
import { assignableQuery } from "../../engineering/queries";
import type { SummaryPoint } from "./types";

interface ProjectOption {
  id: string;
  key: string;
  name: string;
}

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

function firstLine(text: string) {
  const line = text.split("\n").find((item) => item.trim())?.trim() ?? "";
  return line.length > 120 ? `${line.slice(0, 117)}...` : line;
}

/** A team lead creates a ticket from a point: project, assignee, priority, and due date. */
export function CreateTaskDialog({ meetingProjectId, point, onClose }: { meetingProjectId: string | null; point: SummaryPoint; onClose: () => void }) {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "options"], queryFn: () => apiRequest<ProjectOption[]>("/engineering/projects/options") });
  const [projectId, setProjectId] = useState(meetingProjectId ?? "");
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ id: string; reference: string; projectId: string } | null>(null);
  const people = useQuery(assignableQuery(projectId, projectId !== ""));
  const options = projects.data?.data ?? [];
  const chosen = projectId || options[0]?.id || "";

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiRequest<{ id: string; reference: string; projectId: string }>(`/meetings/summary/points/${point.id}/tickets`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setCreated(result.data);
      toast("Task created.");
      void queryClient.invalidateQueries({ queryKey: ["summary"] });
      void queryClient.invalidateQueries({ queryKey: ["work"] });
      void queryClient.invalidateQueries({ queryKey: ["insights", "overview", result.data.projectId] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the task."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const assigneeId = String(form.get("assigneeId") ?? "");
    const dueDate = String(form.get("dueDate") ?? "");
    create.mutate({
      projectId: chosen,
      title: String(form.get("title")),
      priority: String(form.get("priority")),
      ...(assigneeId ? { assigneeId } : {}),
      ...(dueDate ? { dueDate } : {}),
    });
  }

  if (created) {
    return (
      <Modal open title="Task created" size="sm" dirty={false} onClose={onClose}>
        <div className="grid gap-4">
          <p className="text-[14px]">
            <Link className="font-medium text-primary hover:underline" to={`/engineering/${created.projectId}/work/${created.id}`}>
              {created.reference}
            </Link>{" "}
            was created from this point.
          </p>
          <div className="flex justify-end">
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open title="Create a task from this point" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Title" name="title" required maxLength={200} defaultValue={firstLine(point.plainText)} />
        <SelectField label="Project" name="projectId" value={chosen} onChange={(event) => setProjectId(event.target.value)} required>
          {options.map((project) => (
            <option key={project.id} value={project.id}>
              {project.key} · {project.name}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Assignee" name="assigneeId" defaultValue="">
            <option value="">Unassigned</option>
            {(people.data?.data ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {fullName(person)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Priority" name="priority" defaultValue="MEDIUM">
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {labelize(priority)}
              </option>
            ))}
          </SelectField>
        </div>
        <Field label="Due date" name="dueDate" type="date" />
        <p className="text-[12px] text-neutral">The point's text becomes the description. The task keeps a link back to this meeting.</p>
        {error ? (
          <p role="alert" className="text-[13px] text-danger-ink">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!chosen} loading={create.isPending} loadingLabel="Creating">
            Create task
          </Button>
        </div>
      </form>
    </Modal>
  );
}
