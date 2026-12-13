import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "../../components/toast";
import { Button, Field, Modal, SelectField } from "../../components/ui";
import { fromKigaliInput, toKigaliInput } from "../../lib/format";
import { apiRequest, ApiError, fieldError } from "../../services/api/client";
import { can, useSession } from "../../services/auth/session";
import { meetingTypesQuery } from "../meetings/queries";
import { rememberRecent } from "./recent";

export type QuickKind = "ticket" | "meeting" | "project";

interface ProjectOption {
  id: string;
  name: string;
  key: string;
}

interface Department {
  id: string;
  name: string;
}

function defaultMeetingStart(): string {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return toKigaliInput(date);
}

/**
 * Title first, sensible defaults, Ctrl+Enter to submit, and create-and-add-another.
 * Ticket needs a project. Meeting needs a department and type. Project needs a department and key.
 */
export function QuickCreate({ kind, open, onClose }: { kind: QuickKind | null; open: boolean; onClose: () => void }) {
  const { profile } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const titleId = useId();
  const [error, setError] = useState("");
  const [formKey, setFormKey] = useState(0);

  const projects = useQuery({
    queryKey: ["projects", "options"],
    queryFn: () => apiRequest<ProjectOption[]>("/engineering/projects/options"),
    enabled: open && kind === "ticket" && can(profile, "projects.view"),
  });
  const departments = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/departments"),
    enabled: open && (kind === "meeting" || kind === "project") && can(profile, "departments.view"),
  });
  const types = useQuery({ ...meetingTypesQuery(), enabled: open && kind === "meeting" });

  useEffect(() => {
    if (!open) return;
    setError("");
    const timer = window.setTimeout(() => document.getElementById(titleId)?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open, kind, titleId, formKey]);

  const createTicket = useMutation({
    mutationFn: (body: object) =>
      apiRequest<{ id: string; title: string; number: number }>("/engineering/work", { method: "POST", body: JSON.stringify(body) }),
  });
  const createMeeting = useMutation({
    mutationFn: (body: object) => apiRequest<{ id: string; title: string }>("/meetings", { method: "POST", body: JSON.stringify(body) }),
  });
  const createProject = useMutation({
    mutationFn: (body: object) =>
      apiRequest<{ id: string; name: string; key: string }>("/engineering/projects", { method: "POST", body: JSON.stringify(body) }),
  });

  if (!kind) return null;
  const heading = kind === "ticket" ? "Create a ticket" : kind === "meeting" ? "Schedule a meeting" : "Create a project";
  const pending = createTicket.isPending || createMeeting.isPending || createProject.isPending;
  const departmentOptions = departments.data?.data ?? profile?.departments ?? [];

  async function create(form: HTMLFormElement, addAnother: boolean) {
    if (!profile || !kind) return;
    setError("");
    const data = new FormData(form);
    try {
      if (kind === "ticket") {
        const projectId = String(data.get("projectId"));
        const result = await createTicket.mutateAsync({ projectId, kind: "TASK", title: String(data.get("title")), priority: "MEDIUM" });
        toast(result.message);
        void queryClient.invalidateQueries({ queryKey: ["work"] });
        const project = projects.data?.data.find((entry) => entry.id === projectId);
        rememberRecent({
          type: "work",
          id: result.data.id,
          title: result.data.title,
          subtitle: project ? `${project.key}-${result.data.number}` : "Ticket",
          link: `/engineering/${projectId}/work/${result.data.id}`,
        });
        if (addAnother) {
          setFormKey((value) => value + 1);
          return;
        }
        onClose();
        navigate(`/engineering/${projectId}/work/${result.data.id}`);
        return;
      }
      if (kind === "meeting") {
        const startsAt = fromKigaliInput(String(data.get("startsAt") ?? ""));
        if (!startsAt) {
          setError("Choose when the meeting starts.");
          return;
        }
        const result = await createMeeting.mutateAsync({
          departmentId: String(data.get("departmentId")),
          typeId: String(data.get("typeId")),
          title: String(data.get("title")),
          startsAt,
          participantIds: [],
        });
        toast(result.message);
        void queryClient.invalidateQueries({ queryKey: ["meetings"] });
        rememberRecent({ type: "meeting", id: result.data.id, title: result.data.title, subtitle: "Meeting", link: `/meetings/${result.data.id}` });
        if (addAnother) {
          setFormKey((value) => value + 1);
          return;
        }
        onClose();
        navigate(`/meetings/${result.data.id}`);
        return;
      }
      const result = await createProject.mutateAsync({
        name: String(data.get("title")),
        key: String(data.get("key")).toUpperCase(),
        departmentId: String(data.get("departmentId")),
        ownerId: profile.id,
      });
      toast(result.message);
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      rememberRecent({ type: "project", id: result.data.id, title: result.data.name, subtitle: result.data.key, link: `/engineering/${result.data.id}` });
      if (addAnother) {
        setFormKey((value) => value + 1);
        return;
      }
      onClose();
      navigate(`/engineering/${result.data.id}`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not create that.");
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create(event.currentTarget, false);
  }

  return (
    <Modal open={open} title={heading} onClose={onClose} error={error} size="md" description="Press Ctrl+Enter to create. Title comes first.">
      <form
        key={formKey}
        className="grid gap-4"
        onSubmit={onSubmit}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            void create(event.currentTarget, false);
          }
        }}
      >
        <Field
          id={titleId}
          label={kind === "project" ? "Name" : "Title"}
          name="title"
          required
          minLength={2}
          maxLength={200}
          error={fieldError(createTicket.error ?? createMeeting.error ?? createProject.error, "title")}
        />
        {kind === "ticket" ? (
          <SelectField label="Project" name="projectId" required defaultValue={projects.data?.data[0]?.id ?? ""}>
            {(projects.data?.data ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.key} — {project.name}
              </option>
            ))}
          </SelectField>
        ) : null}
        {kind === "meeting" ? (
          <>
            <SelectField label="Department" name="departmentId" required defaultValue={departmentOptions[0]?.id ?? ""}>
              {departmentOptions.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Type" name="typeId" required defaultValue={types.data?.data[0]?.id ?? ""}>
              {(types.data?.data ?? []).map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </SelectField>
            <Field label="Starts (Kigali time)" name="startsAt" type="datetime-local" required defaultValue={defaultMeetingStart()} />
          </>
        ) : null}
        {kind === "project" ? (
          <>
            <Field label="Key" name="key" required minLength={2} maxLength={10} placeholder="ENG" error={fieldError(createProject.error, "key")} />
            <SelectField label="Department" name="departmentId" required defaultValue={departmentOptions[0]?.id ?? ""}>
              {departmentOptions.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </SelectField>
          </>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            loading={pending}
            onClick={(event) => {
              const form = event.currentTarget.form;
              if (form) void create(form, true);
            }}
          >
            Create and add another
          </Button>
          <Button type="submit" loading={pending}>
            Create
          </Button>
        </div>
      </form>
    </Modal>
  );
}
