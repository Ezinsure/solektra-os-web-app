import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { toast } from "../../../components/toast";
import { Button, Field, Modal, SelectField, TextareaField } from "../../../components/ui";
import { formatDate } from "../../../lib/format";
import { apiRequest, ApiError, fieldError } from "../../../services/api/client";
import { kigaliToday } from "./logic";
import type { Sprint } from "./types";

function useSprintCalls(projectId: string, onDone: () => void) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["planning", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["board", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["work"] });
    void queryClient.invalidateQueries({ queryKey: ["project", projectId], exact: true });
    void queryClient.invalidateQueries({ queryKey: ["insights", "overview", projectId] });
  };
  const run = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body?: object; message: string }) => apiRequest(path, { method, body: body ? JSON.stringify(body) : undefined }),
    onSuccess: (_result, input) => {
      setError("");
      toast(input.message);
      refresh();
      onDone();
    },
    onError: (caught) => {
      setError(caught instanceof ApiError ? caught.message : "That did not work. Check your connection and try again.");
      refresh();
    },
  });
  return { run, error, clear: () => setError(""), failure: run.error };
}

/** Creates a sprint, or edits a planned or active one. */
export function SprintFormDialog({ projectId, sprint, open, onClose }: { projectId: string; sprint: Sprint | null; open: boolean; onClose: () => void }) {
  const calls = useSprintCalls(projectId, onClose);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      name: String(form.get("name") ?? "").trim() || undefined,
      goal: String(form.get("goal") ?? "").trim(),
      startsOn: String(form.get("startsOn") ?? "") || (sprint ? null : undefined),
      endsOn: String(form.get("endsOn") ?? "") || (sprint ? null : undefined),
    };
    if (sprint) {
      calls.run.mutate({ path: `/engineering/sprints/${sprint.id}`, method: "PATCH", body: { ...body, goal: body.goal || null, version: sprint.version }, message: "Sprint saved." });
    } else {
      calls.run.mutate({ path: `/engineering/projects/${projectId}/sprints`, method: "POST", body: { ...body, goal: body.goal || undefined }, message: "Sprint created." });
    }
  }
  return (
    <Modal open={open} title={sprint ? "Edit sprint" : "Create a sprint"} onClose={onClose} error={calls.error}>
      <form onSubmit={submit} className="grid gap-4" key={sprint?.id ?? "new"}>
        <Field label="Name" name="name" defaultValue={sprint?.name ?? ""} maxLength={80} placeholder={sprint ? undefined : "Leave blank for the next sprint number"} error={fieldError(calls.failure, "name")} />
        <TextareaField label="Goal" name="goal" defaultValue={sprint?.goal ?? ""} maxLength={500} rows={2} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" name="startsOn" type="date" defaultValue={sprint?.startsOn?.slice(0, 10) ?? ""} error={fieldError(calls.failure, "startsOn")} />
          <Field label="Ends" name="endsOn" type="date" defaultValue={sprint?.endsOn?.slice(0, 10) ?? ""} error={fieldError(calls.failure, "endsOn")} />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={calls.run.isPending} loadingLabel="Saving">
            {sprint ? "Save sprint" : "Create sprint"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function addDays(key: string, days: number) {
  const date = new Date(`${key}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Confirms the dates and starts a planned sprint. */
export function StartSprintDialog({ projectId, sprint, count, onClose }: { projectId: string; sprint: Sprint | null; count: number; onClose: () => void }) {
  const calls = useSprintCalls(projectId, onClose);
  const startsOn = sprint?.startsOn?.slice(0, 10) ?? kigaliToday();
  const endsOn = sprint?.endsOn?.slice(0, 10) ?? addDays(startsOn, 14);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sprint) return;
    const form = new FormData(event.currentTarget);
    calls.run.mutate({
      path: `/engineering/sprints/${sprint.id}/start`,
      method: "POST",
      body: { version: sprint.version, startsOn: String(form.get("startsOn")), endsOn: String(form.get("endsOn")) },
      message: `${sprint.name} started.`,
    });
  }
  return (
    <Modal open={sprint !== null} title={sprint ? `Start ${sprint.name}` : "Start sprint"} size="sm" onClose={onClose} error={calls.error} description={`${count} ${count === 1 ? "ticket is" : "tickets are"} planned. The board will show this sprint.`}>
      {sprint ? (
        <form onSubmit={submit} className="grid gap-4" key={sprint.id}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts" name="startsOn" type="date" required defaultValue={startsOn} />
            <Field label="Ends" name="endsOn" type="date" required defaultValue={endsOn} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={calls.run.isPending} loadingLabel="Starting">
              Start sprint
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}

/** Shows what is finished and lets the lead choose where unfinished tickets go. */
export function CompleteSprintDialog({
  projectId,
  sprint,
  doneCount,
  openCount,
  planned,
  onClose,
}: {
  projectId: string;
  sprint: Sprint | null;
  doneCount: number;
  openCount: number;
  planned: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const calls = useSprintCalls(projectId, onClose);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sprint) return;
    const carryTo = String(new FormData(event.currentTarget).get("carryTo") ?? "");
    calls.run.mutate({
      path: `/engineering/sprints/${sprint.id}/complete`,
      method: "POST",
      body: { version: sprint.version, carryTo: carryTo || null },
      message: `${sprint.name} completed.`,
    });
  }
  return (
    <Modal
      open={sprint !== null}
      title={sprint ? `Complete ${sprint.name}` : "Complete sprint"}
      size="sm"
      onClose={onClose}
      error={calls.error}
      description={`${doneCount} finished. ${openCount} not finished.`}
    >
      {sprint ? (
        <form onSubmit={submit} className="grid gap-4" key={sprint.id}>
          {openCount > 0 ? (
            <SelectField label="Move the unfinished tickets to" name="carryTo" defaultValue={planned[0]?.id ?? ""}>
              <option value="">The backlog</option>
              {planned.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </SelectField>
          ) : (
            <p className="text-[14px]">Everything in this sprint is finished.</p>
          )}
          {sprint.endsOn ? <p className="text-[12px] text-neutral">Planned to end on {formatDate(sprint.endsOn)}. What finished is recorded and does not change later.</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={calls.run.isPending} loadingLabel="Completing">
              Complete sprint
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
