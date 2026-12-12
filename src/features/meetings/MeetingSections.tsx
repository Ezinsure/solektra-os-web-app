import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Avatar } from "../../components/Avatar";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { toast } from "../../components/toast";
import { Badge, Button, Field, SelectField, TextareaField } from "../../components/ui";
import { fullName } from "../../lib/engineering";
import { formatDateTime } from "../../lib/format";
import type { AgendaItem, DecisionEntry, MeetingDetail } from "../../lib/meetings";
import { apiRequest, ApiError, fieldError } from "../../services/api/client";
import { meetingPeopleQuery } from "./queries";

/** Runs a change to a meeting's content, then reloads the meeting. Errors stay visible next to the form. */
function useMeetingChange<T>(meetingId: string, request: (input: T) => Promise<{ message: string }>, fallback: string, after?: () => void) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: request,
    onSuccess: (result) => {
      setError("");
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["meeting", meetingId] });
      void queryClient.invalidateQueries({ queryKey: ["meetings"] });
      after?.();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : fallback),
  });
  return { mutation, error };
}

function ErrorLine({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="text-[13px] text-danger-ink">
      {message}
    </p>
  ) : null;
}

function Row({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-4 border-t border-line py-3 first:border-t-0">
      <div className="min-w-0 flex-1">{children}</div>
      {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
    </li>
  );
}

/** Title and notes form used to add and to edit agenda items and decisions. */
function TextItemForm({
  titleLabel,
  notesLabel,
  initial,
  submitLabel,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  titleLabel: string;
  notesLabel: string;
  initial?: { title: string; text: string };
  submitLabel: string;
  busy: boolean;
  error?: string;
  onSubmit: (title: string, text: string) => void;
  onCancel?: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSubmit(String(form.get("title")), String(form.get("text") ?? ""));
    if (!initial) event.currentTarget.reset();
  }
  return (
    <form onSubmit={submit} className="grid gap-3">
      <Field label={titleLabel} name="title" defaultValue={initial?.title} required maxLength={200} error={error} />
      <TextareaField label={notesLabel} name="text" defaultValue={initial?.text} rows={2} maxLength={10000} />
      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={busy} loadingLabel="Saving">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function AgendaSection({ meeting }: { meeting: MeetingDetail }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AgendaItem | null>(null);
  const base = `/meetings/${meeting.id}/agenda`;
  const add = useMeetingChange(meeting.id, (input: { title: string; notes: string }) => apiRequest(base, { method: "POST", body: JSON.stringify(input) }), "Could not add the agenda item.");
  const edit = useMeetingChange(
    meeting.id,
    (input: { id: string; title: string; notes: string }) => apiRequest(`${base}/${input.id}`, { method: "PATCH", body: JSON.stringify({ title: input.title, notes: input.notes }) }),
    "Could not save the agenda item.",
    () => setEditing(null),
  );
  const remove = useMeetingChange(meeting.id, (id: string) => apiRequest(`${base}/${id}`, { method: "DELETE" }), "Could not remove the agenda item.", () => setRemoving(null));

  return (
    <section aria-label="Agenda" className="grid gap-4">
      {meeting.agendaItems.length === 0 ? (
        <p className="py-6 text-center text-[14px] text-neutral">{meeting.canUpdate ? "No agenda yet. Add the topics to cover." : "No agenda has been set."}</p>
      ) : (
        <ol aria-label="Agenda items" className="grid">
          {meeting.agendaItems.map((item, index) => (
            <Row
              key={item.id}
              actions={
                meeting.canUpdate && editing !== item.id ? (
                  <>
                    <Button type="button" variant="ghost" className="px-2 py-1 text-[12px]" aria-label={`Edit ${item.title}`} onClick={() => setEditing(item.id)}>
                      Edit
                    </Button>
                    <Button type="button" variant="ghost" className="px-2 py-1 text-[12px]" aria-label={`Remove ${item.title}`} onClick={() => setRemoving(item)}>
                      Remove
                    </Button>
                  </>
                ) : null
              }
            >
              {editing === item.id ? (
                <TextItemForm
                  titleLabel="Topic"
                  notesLabel="Notes"
                  initial={{ title: item.title, text: item.notes ?? "" }}
                  submitLabel="Save topic"
                  busy={edit.mutation.isPending}
                  error={edit.error || fieldError(edit.mutation.error, "title")}
                  onSubmit={(title, notes) => edit.mutation.mutate({ id: item.id, title, notes })}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <div className="flex gap-3">
                  <span className="tabular w-6 shrink-0 text-[13px] text-neutral">{index + 1}.</span>
                  <div className="min-w-0">
                    <p className="font-medium">{item.title}</p>
                    {item.notes ? <p className="mt-1 whitespace-pre-wrap text-[13px] text-neutral">{item.notes}</p> : null}
                  </div>
                </div>
              )}
            </Row>
          ))}
        </ol>
      )}
      {meeting.canUpdate ? (
        <div className="border-t border-line pt-4">
          <h3 className="mb-3 text-[13px] font-semibold">Add a topic</h3>
          <TextItemForm
            titleLabel="Topic"
            notesLabel="Notes (optional)"
            submitLabel="Add topic"
            busy={add.mutation.isPending}
            error={add.error || fieldError(add.mutation.error, "title")}
            onSubmit={(title, notes) => add.mutation.mutate({ title, notes })}
          />
        </div>
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        title="Remove this topic?"
        description={removing ? `"${removing.title}" will be removed from the agenda.` : ""}
        confirmLabel="Remove topic"
        busy={remove.mutation.isPending}
        onConfirm={() => removing && remove.mutation.mutate(removing.id)}
        onCancel={() => setRemoving(null)}
      />
      <ErrorLine message={remove.error} />
    </section>
  );
}

export function DecisionsSection({ meeting }: { meeting: MeetingDetail }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<DecisionEntry | null>(null);
  const base = `/meetings/${meeting.id}/decisions`;
  const add = useMeetingChange(meeting.id, (input: { title: string; description: string }) => apiRequest(base, { method: "POST", body: JSON.stringify(input) }), "Could not record the decision.");
  const edit = useMeetingChange(
    meeting.id,
    (input: { id: string; title: string; description: string }) => apiRequest(`${base}/${input.id}`, { method: "PATCH", body: JSON.stringify({ title: input.title, description: input.description }) }),
    "Could not save the decision.",
    () => setEditing(null),
  );
  const remove = useMeetingChange(meeting.id, (id: string) => apiRequest(`${base}/${id}`, { method: "DELETE" }), "Could not remove the decision.", () => setRemoving(null));

  return (
    <section aria-label="Decisions" className="grid gap-4">
      {meeting.decisions.length === 0 ? (
        <p className="py-6 text-center text-[14px] text-neutral">{meeting.canUpdate ? "No decisions recorded yet." : "No decisions were recorded."}</p>
      ) : (
        <ul aria-label="Decision list" className="grid">
          {meeting.decisions.map((decision) => (
            <Row
              key={decision.id}
              actions={
                meeting.canUpdate && editing !== decision.id ? (
                  <>
                    <Button type="button" variant="ghost" className="px-2 py-1 text-[12px]" aria-label={`Edit ${decision.title}`} onClick={() => setEditing(decision.id)}>
                      Edit
                    </Button>
                    <Button type="button" variant="ghost" className="px-2 py-1 text-[12px]" aria-label={`Remove ${decision.title}`} onClick={() => setRemoving(decision)}>
                      Remove
                    </Button>
                  </>
                ) : null
              }
            >
              {editing === decision.id ? (
                <TextItemForm
                  titleLabel="Decision"
                  notesLabel="Details"
                  initial={{ title: decision.title, text: decision.description ?? "" }}
                  submitLabel="Save decision"
                  busy={edit.mutation.isPending}
                  error={edit.error || fieldError(edit.mutation.error, "title")}
                  onSubmit={(title, description) => edit.mutation.mutate({ id: decision.id, title, description })}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <div>
                  <p className="font-medium">{decision.title}</p>
                  {decision.description ? <p className="mt-1 whitespace-pre-wrap text-[13px]">{decision.description}</p> : null}
                  <p className="mt-1 text-[12px] text-neutral">
                    Recorded by {fullName(decision.recordedBy)} · {formatDateTime(decision.createdAt)}
                  </p>
                </div>
              )}
            </Row>
          ))}
        </ul>
      )}
      {meeting.canUpdate ? (
        <div className="border-t border-line pt-4">
          <h3 className="mb-3 text-[13px] font-semibold">Record a decision</h3>
          <TextItemForm
            titleLabel="Decision"
            notesLabel="Details (optional)"
            submitLabel="Record decision"
            busy={add.mutation.isPending}
            error={add.error || fieldError(add.mutation.error, "title")}
            onSubmit={(title, description) => add.mutation.mutate({ title, description })}
          />
        </div>
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        title="Remove this decision?"
        description={removing ? `"${removing.title}" will be removed. The change is kept in the audit log.` : ""}
        confirmLabel="Remove decision"
        busy={remove.mutation.isPending}
        onConfirm={() => removing && remove.mutation.mutate(removing.id)}
        onCancel={() => setRemoving(null)}
      />
      <ErrorLine message={remove.error} />
    </section>
  );
}

export function ParticipantsSection({ meeting }: { meeting: MeetingDetail }) {
  const people = useQuery({ ...meetingPeopleQuery(meeting.department.id), enabled: meeting.canUpdate });
  const current = new Set(meeting.participants.map((entry) => entry.userId));
  const candidates = (people.data?.data ?? []).filter((person) => !current.has(person.id));
  const base = `/meetings/${meeting.id}/participants`;
  const add = useMeetingChange(meeting.id, (userId: string) => apiRequest(base, { method: "POST", body: JSON.stringify({ userId }) }), "Could not add the participant.");
  const remove = useMeetingChange(meeting.id, (userId: string) => apiRequest(`${base}/${userId}`, { method: "DELETE" }), "Could not remove the participant.");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const userId = String(new FormData(event.currentTarget).get("userId") ?? "");
    if (userId) add.mutation.mutate(userId);
    event.currentTarget.reset();
  }

  return (
    <section aria-label="Participants" className="grid gap-4">
      <ul aria-label="Participant list" className="grid">
        {meeting.participants.map((entry) => (
          <Row
            key={entry.userId}
            actions={
              meeting.canUpdate && entry.userId !== meeting.organizer.id ? (
                <Button type="button" variant="ghost" className="px-2 py-1 text-[12px]" aria-label={`Remove ${fullName(entry.user)}`} disabled={remove.mutation.isPending} onClick={() => remove.mutation.mutate(entry.userId)}>
                  Remove
                </Button>
              ) : null
            }
          >
            <span className="flex items-center gap-2">
              <Avatar firstName={entry.user.firstName} lastName={entry.user.lastName} id={entry.user.id} size="sm" />
              <span>{fullName(entry.user)}</span>
              {entry.userId === meeting.organizer.id ? <Badge tone="primary">Organizer</Badge> : null}
            </span>
          </Row>
        ))}
      </ul>
      {meeting.canUpdate ? (
        <form onSubmit={submit} className="flex items-end gap-2 border-t border-line pt-4">
          <div className="min-w-0 flex-1">
            <SelectField label="Add a participant" name="userId" defaultValue="" disabled={candidates.length === 0}>
              <option value="">{candidates.length === 0 ? "Everyone in the department is invited" : "Choose a person"}</option>
              {candidates.map((person) => (
                <option key={person.id} value={person.id}>
                  {fullName(person)}
                </option>
              ))}
            </SelectField>
          </div>
          <Button type="submit" loading={add.mutation.isPending} loadingLabel="Adding" disabled={candidates.length === 0}>
            Add
          </Button>
        </form>
      ) : null}
      <ErrorLine message={add.error || remove.error} />
    </section>
  );
}
