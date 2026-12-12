import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Badge, Button, DataTable, PageHeader, statusTone } from "../components/ui";
import { CreateMeetingDialog } from "../features/meetings/MeetingDialogs";
import { meetingTypesQuery } from "../features/meetings/queries";
import { fullName, labelize } from "../lib/engineering";
import { formatDateTime } from "../lib/format";
import { MEETING_STATUSES, type MeetingSummary } from "../lib/meetings";
import { useServerTable } from "../lib/useServerTable";
import { apiRequest } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface Department {
  id: string;
  name: string;
}

const FILTERS = { Status: "status", When: "when", Type: "typeId" };
const SORTS = { title: "title", when: "startsAt", status: "status" };
const WHEN_LABELS = { upcoming: "Upcoming", past: "Past" };

export function MeetingsPage() {
  const { profile } = useSession();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const table = useServerTable({ filterParams: FILTERS, sortParams: SORTS, defaultSort: { key: "when", direction: "desc" } });
  const meetings = useQuery({
    queryKey: ["meetings", table.query],
    queryFn: () => apiRequest<MeetingSummary[]>(`/meetings?${table.query}`),
    placeholderData: keepPreviousData,
  });
  const types = useQuery(meetingTypesQuery());
  const canCreate = can(profile, "meetings.create");
  const departments = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/departments"),
    enabled: canCreate,
  });

  const typeList = types.data?.data ?? [];
  const filtered = table.search !== "" || Object.keys(table.filters).length > 0;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Meetings"
        description="Schedule meetings, set the agenda, and record who attended and what was decided."
        action={
          canCreate ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              Schedule meeting
            </Button>
          ) : null
        }
      />
      {meetings.isError ? (
        <p role="alert" className="text-[13px] text-danger-ink">
          Could not load meetings.{" "}
          <button type="button" className="font-medium underline" onClick={() => void meetings.refetch()}>
            Try again
          </button>
        </p>
      ) : null}
      <DataTable
        rows={meetings.data?.data ?? []}
        loading={meetings.isPending}
        empty={filtered ? "No meetings match these filters." : canCreate ? "No meetings yet. Schedule the first one." : "No meetings yet."}
        caption="Meetings"
        rowKey={(meeting) => meeting.id}
        server={table.server(meetings.data?.pagination?.total ?? 0)}
        filters={[
          { label: "Status", options: MEETING_STATUSES, labels: Object.fromEntries(MEETING_STATUSES.map((status) => [status, labelize(status)])) },
          { label: "When", options: ["upcoming", "past"], labels: WHEN_LABELS },
          { label: "Type", options: typeList.map((type) => type.id), labels: Object.fromEntries(typeList.map((type) => [type.id, type.name])) },
        ]}
        columns={[
          {
            key: "title",
            header: "Meeting",
            sortable: true,
            render: (meeting) => (
              <Link to={`/meetings/${meeting.id}`} className="font-medium text-primary hover:underline">
                {meeting.title}
              </Link>
            ),
          },
          { key: "type", header: "Type", render: (meeting) => meeting.type.name },
          { key: "when", header: "Starts", sortable: true, render: (meeting) => formatDateTime(meeting.startsAt) },
          { key: "status", header: "Status", sortable: true, render: (meeting) => <Badge tone={statusTone(meeting.status)}>{labelize(meeting.status)}</Badge> },
          { key: "organizer", header: "Organizer", render: (meeting) => fullName(meeting.organizer) },
          {
            key: "content",
            header: "Content",
            render: (meeting) => (
              <span className="text-[13px] text-neutral">
                {meeting._count.participants} people · {meeting._count.agendaItems} topics · {meeting._count.decisions} decisions
              </span>
            ),
          },
        ]}
      />
      <CreateMeetingDialog
        open={createOpen}
        departments={departments.data?.data ?? profile?.departments ?? []}
        onClose={() => setCreateOpen(false)}
        onCreated={(meeting) => {
          setCreateOpen(false);
          navigate(`/meetings/${meeting.id}`);
        }}
      />
    </div>
  );
}
