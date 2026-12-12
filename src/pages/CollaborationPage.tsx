import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../components/toast";
import { Badge, Button, DataTable, Field, Modal, PageHeader, SelectField, statusTone } from "../components/ui";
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
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [convertId, setConvertId] = useState<string | null>(null);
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
    queryKey: ["projects", "options"],
    enabled: can(profile, "projects.view"),
    queryFn: () => apiRequest<Array<Named & { key: string }>>("/engineering/projects/options"),
  });

  const invalidate = async (result?: { message?: string }) => {
    setError("");
    if (result?.message) toast(result.message);
    await queryClient.invalidateQueries({ queryKey: ["meetings"] });
    await queryClient.invalidateQueries({ queryKey: ["contributions"] });
    await queryClient.invalidateQueries({ queryKey: ["requirements"] });
  };
  const fail = (caught: unknown, fallback: string) => {
    const message = caught instanceof ApiError ? caught.message : fallback;
    setError(message);
    toast(message, "error");
  };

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
    setMeetingOpen(false);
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
    setContributionOpen(false);
  }

  const meetingRows = meetings.data?.data ?? [];
  const contributionRows = contributions.data?.data ?? [];
  const requirementRows = requirements.data?.data ?? [];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Collaboration"
        description="Meetings, contributions, review, and approved requirements."
        action={
          <div className="flex gap-2">
            {can(profile, "contributions.submit") ? (
              <Button type="button" variant="secondary" onClick={() => setContributionOpen(true)}>
                Submit contribution
              </Button>
            ) : null}
            {can(profile, "meetings.create") ? (
              <Button type="button" onClick={() => setMeetingOpen(true)}>
                Schedule meeting
              </Button>
            ) : null}
          </div>
        }
      />
      {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
      <DataTable
        rows={meetingRows}
        loading={meetings.isPending}
        empty="No meetings yet."
        rowKey={(meeting) => meeting.id}
        searchText={(meeting) => `${meeting.title} ${meeting.type.name} ${meeting.status} ${meeting.organizer.firstName} ${meeting.organizer.lastName}`}
        filters={[{ label: "Status", options: [...new Set(meetingRows.map((meeting) => meeting.status))], value: (meeting) => meeting.status }]}
        columns={[
          { key: "title", header: "Meeting", sortable: true, sortValue: (meeting) => meeting.title, render: (meeting) => <span className="font-medium">{meeting.title}</span> },
          { key: "type", header: "Type", sortable: true, sortValue: (meeting) => meeting.type.name, render: (meeting) => meeting.type.name },
          { key: "status", header: "Status", sortable: true, sortValue: (meeting) => meeting.status, render: (meeting) => <Badge tone={statusTone(meeting.status)}>{meeting.status}</Badge> },
          { key: "when", header: "Starts", sortable: true, sortValue: (meeting) => meeting.startsAt, render: (meeting) => new Date(meeting.startsAt).toLocaleString() },
          { key: "organizer", header: "Organizer", sortable: true, sortValue: (meeting) => meeting.organizer.lastName, render: (meeting) => `${meeting.organizer.firstName} ${meeting.organizer.lastName}` },
        ]}
      />
      <DataTable
        rows={contributionRows}
        loading={contributions.isPending}
        empty="No contributions yet."
        rowKey={(contribution) => contribution.id}
        searchText={(contribution) => `${contribution.title} ${contribution.type.name} ${contribution.status} ${contribution.author.firstName} ${contribution.author.lastName}`}
        filters={[{ label: "Status", options: [...new Set(contributionRows.map((item) => item.status))], value: (item) => item.status }]}
        columns={[
          { key: "title", header: "Contribution", sortable: true, sortValue: (item) => item.title, render: (item) => <span className="font-medium">{item.title}</span> },
          { key: "type", header: "Type", sortable: true, sortValue: (item) => item.type.name, render: (item) => item.type.name },
          { key: "author", header: "Author", sortable: true, sortValue: (item) => item.author.lastName, render: (item) => `${item.author.firstName} ${item.author.lastName}` },
          { key: "source", header: "Source", render: (item) => item.meeting?.title ?? "Outside a meeting" },
          { key: "status", header: "Status", sortable: true, sortValue: (item) => item.status, render: (item) => <Badge tone={statusTone(item.status)}>{item.status}</Badge> },
          {
            key: "review",
            header: "",
            render: (item) =>
              can(profile, "meetings.approve") && item.status !== "APPROVED" && item.status !== "REJECTED" ? (
                <div className="flex justify-end gap-2">
                  <Button type="button" onClick={() => review.mutate({ id: item.id, status: "APPROVED" })}>Approve</Button>
                  <Button type="button" variant="secondary" onClick={() => review.mutate({ id: item.id, status: "REJECTED" })}>Reject</Button>
                </div>
              ) : null,
          },
        ]}
      />
      {can(profile, "requirements.view") ? (
        <DataTable
          rows={requirementRows}
          loading={requirements.isPending}
          empty="No approved requirements yet."
          rowKey={(requirement) => requirement.id}
          searchText={(requirement) => `${requirement.title} ${requirement.status}`}
          filters={[{ label: "Status", options: [...new Set(requirementRows.map((item) => item.status))], value: (item) => item.status }]}
          columns={[
            { key: "title", header: "Requirement", sortable: true, sortValue: (item) => item.title, render: (item) => <span className="font-medium">{item.title}</span> },
            { key: "kind", header: "Kind", render: (item) => (item.actionable ? "Actionable" : "Informational") },
            { key: "source", header: "Source", render: (item) => (item.contribution.meetingId ? "Meeting" : "Outside a meeting") },
            { key: "links", header: "Tasks", render: (item) => item.links.map((link) => `${link.workItem.project.key}-${link.workItem.number}`).join(", ") || "—" },
            { key: "status", header: "Status", sortable: true, sortValue: (item) => item.status, render: (item) => <Badge tone={statusTone(item.status)}>{item.status}</Badge> },
            {
              key: "convert",
              header: "",
              render: (item) =>
                can(profile, "requirements.convert") && item.actionable && item.links.length === 0 ? (
                  <Button type="button" variant="secondary" onClick={() => setConvertId(item.id)}>Convert</Button>
                ) : null,
            },
          ]}
        />
      ) : null}
      <Modal open={meetingOpen} title="Schedule a meeting" onClose={() => setMeetingOpen(false)}>
        <form onSubmit={onMeeting} className="grid gap-4">
          <Field label="Title" name="title" required />
          <Field label="Starts" name="startsAt" type="datetime-local" required />
          <SelectField label="Department" name="departmentId" required>
            {departments.data?.data.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </SelectField>
          <SelectField label="Type" name="typeId" required>
            {meetingTypes.data?.data.map((type) => (
              <option key={type.id} value={type.id}>{type.name}</option>
            ))}
          </SelectField>
          <Field label="Agenda" name="description" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setMeetingOpen(false)}>Cancel</Button>
            <Button type="submit">Create meeting</Button>
          </div>
        </form>
      </Modal>
      <Modal open={contributionOpen} title="Submit a contribution" onClose={() => setContributionOpen(false)}>
        <form onSubmit={onContribution} className="grid gap-4">
          <Field label="Title" name="title" required />
          <SelectField label="Type" name="typeId" required>
            {contributionTypes.data?.data.map((type) => (
              <option key={type.id} value={type.id}>{type.name}</option>
            ))}
          </SelectField>
          <SelectField label="Department" name="departmentId" required>
            {departments.data?.data.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </SelectField>
          <SelectField label="Meeting" name="meetingId">
            <option value="">Outside a meeting</option>
            {meetingRows.map((meeting) => (
              <option key={meeting.id} value={meeting.id}>{meeting.title}</option>
            ))}
          </SelectField>
          <Field label="Description" name="description" required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setContributionOpen(false)}>Cancel</Button>
            <Button type="submit">Submit</Button>
          </div>
        </form>
      </Modal>
      <Modal open={Boolean(convertId)} title="Convert requirement" onClose={() => setConvertId(null)}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!convertId) return;
            convert.mutate({ id: convertId, projectId: String(new FormData(event.currentTarget).get("projectId")) });
            setConvertId(null);
          }}
        >
          <SelectField label="Project" name="projectId" required>
            {projects.data?.data.map((project) => (
              <option key={project.id} value={project.id}>{project.key} {project.name}</option>
            ))}
          </SelectField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setConvertId(null)}>Cancel</Button>
            <Button type="submit">Convert</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
