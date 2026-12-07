import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Empty, Field, Panel, SelectField } from "../components/ui";
import { apiRequest, ApiError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface Named {
  id: string;
  name: string;
  key?: string;
}

interface Meeting {
  id: string;
  title: string;
  status: string;
  startsAt: string;
  type: { name: string };
  organizer: { firstName: string; lastName: string };
}

interface Contribution {
  id: string;
  title: string;
  description: string;
  status: string;
  author: { firstName: string; lastName: string };
  meeting: { title: string } | null;
  type: { name: string; actionable: boolean };
}

interface Requirement {
  id: string;
  title: string;
  status: string;
  actionable: boolean;
  contribution: { id: string; meetingId: string | null };
  links: { workItem: { id: string; number: number; project: { key: string }; status: string } }[];
}

export function CollaborationPage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const meetings = useQuery({ queryKey: ["meetings"], queryFn: () => apiRequest<Meeting[]>("/collaboration/meetings") });
  const contributions = useQuery({
    queryKey: ["contributions"],
    queryFn: () => apiRequest<Contribution[]>("/collaboration/contributions"),
  });
  const requirements = useQuery({
    queryKey: ["requirements"],
    enabled: can(profile, "requirements.view"),
    queryFn: () => apiRequest<Requirement[]>("/collaboration/requirements"),
  });
  const meetingTypes = useQuery({
    queryKey: ["meeting-types"],
    queryFn: () => apiRequest<Named[]>("/collaboration/meeting-types"),
  });
  const contributionTypes = useQuery({
    queryKey: ["contribution-types"],
    queryFn: () => apiRequest<Array<Named & { actionable: boolean }>>("/collaboration/contribution-types"),
  });
  const departments = useQuery({ queryKey: ["departments"], queryFn: () => apiRequest<Named[]>("/departments") });
  const projects = useQuery({
    queryKey: ["projects"],
    enabled: can(profile, "projects.view"),
    queryFn: () => apiRequest<Array<Named & { key: string }>>("/engineering/projects"),
  });

  const invalidate = async () => {
    setError("");
    await queryClient.invalidateQueries({ queryKey: ["meetings"] });
    await queryClient.invalidateQueries({ queryKey: ["contributions"] });
    await queryClient.invalidateQueries({ queryKey: ["requirements"] });
  };
  const fail = (caught: unknown, fallback: string) => setError(caught instanceof ApiError ? caught.message : fallback);

  const createMeeting = useMutation({
    mutationFn: (body: Record<string, string>) => apiRequest("/collaboration/meetings", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: invalidate,
    onError: (caught) => fail(caught, "Could not create the meeting."),
  });
  const createContribution = useMutation({
    mutationFn: (body: Record<string, string>) =>
      apiRequest("/collaboration/contributions", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: invalidate,
    onError: (caught) => fail(caught, "Could not submit the contribution."),
  });
  const review = useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      apiRequest(`/collaboration/contributions/${input.id}/review`, {
        method: "POST",
        body: JSON.stringify({ status: input.status, notes: input.status === "REJECTED" ? "Not accepted." : "Reviewed." }),
      }),
    onSuccess: invalidate,
    onError: (caught) => fail(caught, "Could not review the contribution."),
  });
  const convert = useMutation({
    mutationFn: (input: { id: string; projectId: string }) =>
      apiRequest(`/collaboration/requirements/${input.id}/convert`, {
        method: "POST",
        body: JSON.stringify({ projectId: input.projectId }),
      }),
    onSuccess: invalidate,
    onError: (caught) => fail(caught, "Could not convert the requirement."),
  });

  function onMeeting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createMeeting.mutate({
      title: String(form.get("title")),
      departmentId: String(form.get("departmentId")),
      typeId: String(form.get("typeId")),
      description: String(form.get("description") ?? ""),
      startsAt: new Date(String(form.get("startsAt"))).toISOString(),
    });
    event.currentTarget.reset();
  }

  function onContribution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const meetingId = String(form.get("meetingId") ?? "");
    createContribution.mutate({
      title: String(form.get("title")),
      description: String(form.get("description")),
      departmentId: String(form.get("departmentId")),
      typeId: String(form.get("typeId")),
      ...(meetingId ? { meetingId } : {}),
    });
    event.currentTarget.reset();
  }

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-[28px] font-semibold">Collaboration</h1>
        <p className="mt-1 text-[14px] text-neutral">Meetings, contributions, review, and approved requirements.</p>
      </header>
      {error ? <p className="text-[13px] text-danger">{error}</p> : null}
      <Panel title="Meetings">
        {meetings.data?.data.length === 0 ? <Empty>No meetings yet.</Empty> : null}
        <ul className="divide-y divide-line">
          {meetings.data?.data.map((meeting) => (
            <li key={meeting.id} className="py-3 text-[14px]">
              <p className="font-medium">{meeting.title}</p>
              <p className="text-[13px] text-neutral">
                {meeting.type.name} · {meeting.status} · {meeting.organizer.firstName} {meeting.organizer.lastName}
              </p>
            </li>
          ))}
        </ul>
      </Panel>
      {can(profile, "meetings.create") ? (
        <Panel title="Schedule a meeting">
          <form onSubmit={onMeeting} className="grid gap-4 md:grid-cols-2">
            <Field label="Title" name="title" required />
            <Field label="Starts" name="startsAt" type="datetime-local" required />
            <SelectField label="Department" name="departmentId" required>
              {departments.data?.data.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Type" name="typeId" required>
              {meetingTypes.data?.data.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </SelectField>
            <Field label="Agenda" name="description" />
            <Button type="submit">Create meeting</Button>
          </form>
        </Panel>
      ) : null}
      <Panel title="Contributions">
        {contributions.data?.data.length === 0 ? <Empty>No contributions yet.</Empty> : null}
        <ul className="divide-y divide-line">
          {contributions.data?.data.map((contribution) => (
            <li key={contribution.id} className="grid gap-2 py-3 text-[14px] md:grid-cols-[1fr_auto]">
              <div>
                <p className="font-medium">{contribution.title}</p>
                <p className="text-[13px] text-neutral">
                  {contribution.type.name} · {contribution.status} · {contribution.author.firstName} {contribution.author.lastName}
                  {contribution.meeting ? ` · ${contribution.meeting.title}` : " · Outside a meeting"}
                </p>
              </div>
              {can(profile, "meetings.approve") && contribution.status !== "APPROVED" && contribution.status !== "REJECTED" ? (
                <div className="flex gap-2">
                  <Button type="button" onClick={() => review.mutate({ id: contribution.id, status: "APPROVED" })}>
                    Approve
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => review.mutate({ id: contribution.id, status: "REJECTED" })}>
                    Reject
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>
      {can(profile, "contributions.submit") ? (
        <Panel title="Submit a contribution">
          <form onSubmit={onContribution} className="grid gap-4 md:grid-cols-2">
            <Field label="Title" name="title" required />
            <SelectField label="Type" name="typeId" required>
              {contributionTypes.data?.data.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Department" name="departmentId" required>
              {departments.data?.data.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="Meeting" name="meetingId">
              <option value="">Outside a meeting</option>
              {meetings.data?.data.map((meeting) => (
                <option key={meeting.id} value={meeting.id}>
                  {meeting.title}
                </option>
              ))}
            </SelectField>
            <Field label="Description" name="description" required />
            <Button type="submit">Submit</Button>
          </form>
        </Panel>
      ) : null}
      {can(profile, "requirements.view") ? (
        <Panel title="Approved requirements">
          {requirements.data?.data.length === 0 ? <Empty>No approved requirements yet.</Empty> : null}
          <ul className="divide-y divide-line">
            {requirements.data?.data.map((requirement) => (
              <li key={requirement.id} className="grid gap-2 py-3 text-[14px] md:grid-cols-[1fr_auto]">
                <div>
                  <p className="font-medium">{requirement.title}</p>
                  <p className="text-[13px] text-neutral">
                    {requirement.status}
                    {requirement.actionable ? " · Actionable" : " · Informational"}
                    {requirement.contribution.meetingId ? "" : " · Originated outside a meeting"}
                    {requirement.links.length > 0
                      ? ` · ${requirement.links.map((link) => `${link.workItem.project.key}-${link.workItem.number}`).join(", ")}`
                      : ""}
                  </p>
                </div>
                {can(profile, "requirements.convert") && requirement.actionable && requirement.links.length === 0 ? (
                  <form
                    className="flex items-end gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const projectId = String(new FormData(event.currentTarget).get("projectId"));
                      convert.mutate({ id: requirement.id, projectId });
                    }}
                  >
                    <SelectField label="Project" name="projectId" required>
                      {projects.data?.data.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.key} {project.name}
                        </option>
                      ))}
                    </SelectField>
                    <Button type="submit">Convert</Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
