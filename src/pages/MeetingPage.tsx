import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { usePageDetail } from "../components/Shell";
import { Skeleton, SkeletonLines } from "../components/Skeleton";
import { Tabs } from "../components/Tabs";
import { Badge, Button, PageHeader, statusTone } from "../components/ui";
import { EditMeetingDialog } from "../features/meetings/MeetingDialogs";
import { AgendaSection, DecisionsSection, ParticipantsSection } from "../features/meetings/MeetingSections";
import { meetingQuery } from "../features/meetings/queries";
import { SummaryTab } from "../features/meetings/summary/SummaryTab";
import { fullName, labelize } from "../lib/engineering";
import { formatDateTime } from "../lib/format";
import { ApiError } from "../services/api/client";

type Tab = "agenda" | "summary" | "participants" | "decisions";

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-neutral">{label}</dt>
      <dd className="mt-1 font-medium">{children}</dd>
    </div>
  );
}

export function MeetingPage() {
  const { meetingId = "" } = useParams();
  const [tab, setTab] = useState<Tab>("agenda");
  const [editOpen, setEditOpen] = useState(false);
  const query = useQuery(meetingQuery(meetingId));
  const meeting = query.data?.data;
  usePageDetail(meeting?.title ?? null);

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="grid gap-4">
        <PageHeader
          title={missing ? "Meeting not found" : "Could not load the meeting"}
          description={missing ? "It may have been removed, or it is not in your workspace." : "Check your connection and try again."}
        />
        <Link to="/meetings" className="text-[13px] font-medium text-primary">
          Back to meetings
        </Link>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="grid gap-6" aria-busy="true" aria-label="Loading meeting">
        <Skeleton className="h-9 w-72" />
        <SkeletonLines lines={4} />
      </div>
    );
  }

  const when = meeting.endsAt ? `${formatDateTime(meeting.startsAt)} to ${formatDateTime(meeting.endsAt)}` : formatDateTime(meeting.startsAt);

  return (
    <div className="grid gap-6">
      <PageHeader
        title={meeting.title}
        description={`${meeting.type.name} · ${meeting.department.name}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone(meeting.status)}>{labelize(meeting.status)}</Badge>
            {meeting.canUpdate ? (
              <Button type="button" variant="secondary" onClick={() => setEditOpen(true)}>
                Edit meeting
              </Button>
            ) : null}
          </div>
        }
      />
      <div className="grid gap-3 border-y border-line py-3">
        {meeting.description ? <p className="max-w-3xl whitespace-pre-wrap text-[14px]">{meeting.description}</p> : null}
        <dl className="flex flex-wrap gap-x-8 gap-y-3 text-[13px]">
          <Meta label="When">{when}</Meta>
          {meeting.location ? <Meta label="Where">{meeting.location}</Meta> : null}
          <Meta label="Organizer">{fullName(meeting.organizer)}</Meta>
          {meeting.project ? (
            <Meta label="Project">
              <Link to={`/engineering/${meeting.project.id}`} className="text-primary hover:underline">
                {meeting.project.name}
              </Link>
            </Meta>
          ) : null}
        </dl>
        {meeting.notes ? (
          <div>
            <h2 className="text-[13px] font-semibold">Notes</h2>
            <p className="mt-1 max-w-3xl whitespace-pre-wrap text-[14px]">{meeting.notes}</p>
          </div>
        ) : null}
      </div>
      <Tabs
        label="Meeting details"
        active={tab}
        onChange={(id) => setTab(id as Tab)}
        tabs={[
          { id: "agenda", label: "Agenda", count: meeting.agendaItems.length },
          { id: "summary", label: "Summary" },
          { id: "participants", label: "Participants", count: meeting.participants.length },
          { id: "decisions", label: "Decisions", count: meeting.decisions.length },
        ]}
      >
        {tab === "agenda" ? (
          <AgendaSection meeting={meeting} />
        ) : tab === "summary" ? (
          <SummaryTab meetingId={meeting.id} projectId={meeting.project?.id ?? null} />
        ) : tab === "participants" ? (
          <ParticipantsSection meeting={meeting} />
        ) : (
          <DecisionsSection meeting={meeting} />
        )}
      </Tabs>
      <EditMeetingDialog meeting={meeting} open={editOpen} onClose={() => setEditOpen(false)} />
    </div>
  );
}
