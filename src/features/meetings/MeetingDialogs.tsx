import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "../../components/toast";
import { Button, Field, Modal, SelectField, TextareaField } from "../../components/ui";
import { fullName, labelize } from "../../lib/engineering";
import { fromKigaliInput, toKigaliInput } from "../../lib/format";
import { MEETING_STATUSES, type MeetingDetail } from "../../lib/meetings";
import { apiRequest, ApiError, fieldError } from "../../services/api/client";
import { useSession } from "../../services/auth/session";
import { meetingPeopleQuery, meetingTypesQuery } from "./queries";

interface Department {
  id: string;
  name: string;
}

export function CreateMeetingDialog({
  open,
  departments,
  onClose,
  onCreated,
}: {
  open: boolean;
  departments: Department[];
  onClose: () => void;
  onCreated: (meeting: MeetingDetail) => void;
}) {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const types = useQuery({ ...meetingTypesQuery(), enabled: open });
  const [departmentId, setDepartmentId] = useState("");
  const selected = departmentId || departments[0]?.id || "";
  const people = useQuery({ ...meetingPeopleQuery(selected), enabled: open && Boolean(selected) });
  const [error, setError] = useState("");

  const create = useMutation({
    mutationFn: (body: object) => apiRequest<MeetingDetail>("/meetings", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["meetings"] });
      onCreated(result.data);
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not create the meeting."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const startsAt = fromKigaliInput(String(form.get("startsAt") ?? ""));
    const endsAt = fromKigaliInput(String(form.get("endsAt") ?? ""));
    if (!startsAt) {
      setError("Choose when the meeting starts.");
      return;
    }
    create.mutate({
      departmentId: selected,
      typeId: String(form.get("typeId")),
      title: String(form.get("title")),
      description: String(form.get("description") ?? ""),
      location: String(form.get("location") ?? ""),
      startsAt,
      ...(endsAt ? { endsAt } : {}),
      participantIds: form.getAll("participantIds").map(String),
    });
  }

  const others = (people.data?.data ?? []).filter((person) => person.id !== profile?.id);

  return (
    <Modal open={open} title="Schedule a meeting" onClose={onClose} error={error} size="lg">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Title" name="title" required minLength={2} maxLength={200} error={fieldError(create.error, "title")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Department" name="departmentId" value={selected} onChange={(event) => setDepartmentId(event.target.value)} required>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Type" name="typeId" required defaultValue="">
            <option value="" disabled>
              Choose a type
            </option>
            {types.data?.data.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts (Kigali time)" name="startsAt" type="datetime-local" required error={fieldError(create.error, "startsAt")} />
          <Field label="Ends (optional)" name="endsAt" type="datetime-local" error={fieldError(create.error, "endsAt")} />
        </div>
        <Field label="Location" name="location" maxLength={200} />
        <TextareaField label="Description" name="description" rows={3} maxLength={10000} />
        <fieldset className="grid gap-2">
          <legend className="text-[13px] font-medium">Participants</legend>
          <p className="text-[12px] text-neutral">You are added automatically. Everyone you choose is told about the meeting.</p>
          {people.isPending && selected ? <p className="text-[13px] text-neutral">Loading people</p> : null}
          <div className="grid max-h-44 gap-1 overflow-auto border border-line p-2 sm:grid-cols-2">
            {others.map((person) => (
              <label key={person.id} className="flex items-center gap-2 px-1 py-1 text-[13px]">
                <input type="checkbox" name="participantIds" value={person.id} />
                {fullName(person)}
              </label>
            ))}
            {!people.isPending && others.length === 0 ? <p className="px-1 py-1 text-[13px] text-neutral">No one else is in this department.</p> : null}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={create.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={create.isPending} loadingLabel="Creating meeting">
            Create meeting
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function EditMeetingDialog({ meeting, open, onClose }: { meeting: MeetingDetail; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const types = useQuery({ ...meetingTypesQuery(), enabled: open });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (body: object) => apiRequest<MeetingDetail>(`/meetings/${meeting.id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setError("");
      toast(result.message);
      queryClient.setQueryData(["meeting", meeting.id], result);
      void queryClient.invalidateQueries({ queryKey: ["meetings"] });
      onClose();
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not save the meeting."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const startsAt = fromKigaliInput(String(form.get("startsAt") ?? ""));
    if (!startsAt) {
      setError("Choose when the meeting starts.");
      return;
    }
    save.mutate({
      title: String(form.get("title")),
      typeId: String(form.get("typeId")),
      status: String(form.get("status")),
      startsAt,
      endsAt: fromKigaliInput(String(form.get("endsAt") ?? "")),
      location: String(form.get("location") ?? ""),
      description: String(form.get("description") ?? ""),
      notes: String(form.get("notes") ?? ""),
    });
  }

  return (
    <Modal open={open} title="Edit meeting" onClose={onClose} error={error} size="lg">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Title" name="title" defaultValue={meeting.title} required minLength={2} maxLength={200} error={fieldError(save.error, "title")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Type" name="typeId" defaultValue={meeting.type.id}>
            {(types.data?.data ?? [meeting.type]).map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Status" name="status" defaultValue={meeting.status}>
            {MEETING_STATUSES.map((status) => (
              <option key={status} value={status}>
                {labelize(status)}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts (Kigali time)" name="startsAt" type="datetime-local" defaultValue={toKigaliInput(meeting.startsAt)} required error={fieldError(save.error, "startsAt")} />
          <Field label="Ends (optional)" name="endsAt" type="datetime-local" defaultValue={meeting.endsAt ? toKigaliInput(meeting.endsAt) : ""} error={fieldError(save.error, "endsAt")} />
        </div>
        <Field label="Location" name="location" defaultValue={meeting.location ?? ""} maxLength={200} />
        <TextareaField label="Description" name="description" defaultValue={meeting.description ?? ""} rows={3} maxLength={10000} />
        <TextareaField label="Notes" name="notes" defaultValue={meeting.notes ?? ""} rows={4} maxLength={10000} hint="Free notes for the meeting." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} loadingLabel="Saving meeting">
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
