import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "../../components/Avatar";
import { Skeleton, SkeletonLines } from "../../components/Skeleton";
import { Tabs } from "../../components/Tabs";
import { toast } from "../../components/toast";
import { Badge, Button, Empty, statusTone } from "../../components/ui";
import {
  COMPLEXITY_POINTS,
  formatDuration,
  fullName,
  labelize,
  PRIORITIES,
  statusesFor,
  type CommentEntry,
  type HistoryEntry,
  type WorkDetail,
} from "../../lib/engineering";
import { formatDateTime } from "../../lib/format";
import { apiRequest, ApiError, type ApiSuccess } from "../../services/api/client";
import { can, useSession } from "../../services/auth/session";
import { AssigneePicker } from "./AssigneePicker";
import { BlockDialog } from "./BlockDialog";
import { InlineText } from "./InlineText";
import { canEditItem } from "./permissions";
import { mergeTimeline, TimelineList } from "./Timeline";
import { useWorkUpdate } from "./useWorkUpdate";
import { workDetailQuery, assignableQuery } from "./queries";
import { workItemKey } from "./workUpdates";

const selectClass = "rounded-control border border-line bg-surface px-2 py-1 text-[13px] disabled:opacity-60";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 border-b border-line py-2 text-[13px]">
      <dt className="text-neutral">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function StageTimes({ stages }: { stages: WorkDetail["stageTimes"] }) {
  const longest = Math.max(1, ...stages.map((stage) => stage.seconds));
  return (
    <section aria-labelledby="stage-times">
      <h3 id="stage-times" className="text-[13px] font-semibold">
        Time in each stage
      </h3>
      <ul className="mt-2 grid gap-2">
        {stages.map((stage) => (
          <li key={stage.status} className="grid grid-cols-[6.5rem_minmax(0,1fr)_5.5rem] items-center gap-3 text-[13px]">
            <span>{labelize(stage.status)}</span>
            <span className="relative block h-1 bg-line" aria-hidden="true">
              <span className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${Math.round((stage.seconds / longest) * 100)}%` }} />
            </span>
            <span className="text-right font-mono text-[12px] text-neutral">{formatDuration(stage.seconds)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface TicketDetailProps {
  projectId: string;
  workId: string;
  /** "panel" is the compact side panel, "page" is the full page. */
  layout: "panel" | "page";
}

export function TicketDetail({ projectId, workId, layout }: TicketDetailProps) {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [blocking, setBlocking] = useState(false);
  const [filter, setFilter] = useState("all");
  const [draft, setDraft] = useState("");
  const { update, conflictDialog } = useWorkUpdate(projectId);

  const canAssign = can(profile, "tasks.assign");
  const detailQuery = useQuery(workDetailQuery(workId));
  const peopleQuery = useQuery(assignableQuery(projectId, canAssign));
  const historyKey = [...workItemKey(workId), "history"];
  const commentsKey = [...workItemKey(workId), "comments"];
  const historyQuery = useQuery({
    queryKey: historyKey,
    queryFn: () => apiRequest<HistoryEntry[]>(`/engineering/work/${workId}/history?limit=100&order=desc`),
  });
  const commentsQuery = useQuery({
    queryKey: commentsKey,
    queryFn: () => apiRequest<CommentEntry[]>(`/engineering/work/${workId}/comments?limit=100&order=desc`),
  });

  const addComment = useMutation({
    mutationFn: (body: string) => apiRequest<CommentEntry>(`/engineering/work/${workId}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: commentsKey });
      const previous = queryClient.getQueryData<ApiSuccess<CommentEntry[]>>(commentsKey);
      if (profile) {
        const pending: CommentEntry = {
          id: `pending-${Date.now()}`,
          body,
          createdAt: new Date().toISOString(),
          author: { id: profile.id, firstName: profile.firstName, lastName: profile.lastName },
        };
        queryClient.setQueryData<ApiSuccess<CommentEntry[]>>(commentsKey, (old) => (old ? { ...old, data: [pending, ...old.data] } : old));
      }
      return { previous };
    },
    onError: (error, body, context) => {
      queryClient.setQueryData(commentsKey, context?.previous);
      setDraft((current) => current || body);
      toast(error instanceof ApiError ? error.message : "Could not post the comment. Your text is still in the box.", "error");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: commentsKey });
      void queryClient.invalidateQueries({ queryKey: workItemKey(workId), exact: true });
      void queryClient.invalidateQueries({ queryKey: ["work"] });
    },
  });

  const timeline = useMemo(
    () => mergeTimeline(historyQuery.data?.data ?? [], commentsQuery.data?.data ?? []),
    [historyQuery.data, commentsQuery.data],
  );

  if (detailQuery.isPending) {
    return (
      <div className="grid gap-4 p-5" aria-busy="true" aria-label="Loading work item">
        <Skeleton className="h-6 w-2/3" />
        <SkeletonLines lines={5} />
      </div>
    );
  }
  if (detailQuery.isError) {
    const missing = detailQuery.error instanceof ApiError && detailQuery.error.status === 404;
    return (
      <div className="grid gap-3 p-5">
        <Empty>{missing ? "This work item was not found, or you cannot see it." : "Could not load this work item."}</Empty>
        {!missing ? (
          <Button type="button" variant="secondary" onClick={() => void detailQuery.refetch()}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  const item = detailQuery.data.data;
  const editable = canEditItem(profile, item);
  const people = peopleQuery.data?.data ?? [];
  const commentsEnabled = can(profile, "comments.create");
  const filtered = timeline.filter((entry) => filter === "all" || (filter === "comments" ? entry.kind === "comment" : entry.kind === "history"));
  const commentCount = commentsQuery.data?.data.length ?? item.commentCount;
  const historyCount = historyQuery.data?.data.length ?? 0;
  const headingClass = layout === "page" ? "text-[24px] font-semibold tracking-[-0.02em]" : "text-[18px] font-semibold";

  function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    addComment.mutate(body);
  }

  const fields = (
    <dl aria-label="Details" className="border-t border-line">
      <Row label="Status">
        <select
          aria-label={`Status for ${item.reference}`}
          disabled={!editable}
          value={item.status}
          onChange={(event) => (event.target.value === "BLOCKED" ? setBlocking(true) : update({ item, patch: { status: event.target.value } }))}
          className={selectClass}
        >
          {statusesFor(item.kind).map((status) => (
            <option key={status} value={status}>
              {labelize(status)}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Priority">
        <select
          aria-label={`Priority for ${item.reference}`}
          disabled={!editable}
          value={item.priority}
          onChange={(event) => update({ item, patch: { priority: event.target.value } })}
          className={selectClass}
        >
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {labelize(priority)}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Assignee">
        <AssigneePicker
          label={`Assignee for ${item.reference}`}
          people={people}
          value={item.assignee}
          editable={canAssign}
          loading={peopleQuery.isPending}
          onChange={(person) => update({ item, patch: { assigneeId: person?.id ?? null }, assignee: person })}
        />
      </Row>
      <Row label="Reporter">
        <span className="flex items-center gap-2">
          <Avatar firstName={item.reporter.firstName} lastName={item.reporter.lastName} id={item.reporter.id} size="sm" />
          {fullName(item.reporter)}
        </span>
      </Row>
      {item.sourceMeeting ? (
        <Row label="From meeting">
          <Link to={`/meetings/${item.sourceMeeting.id}`} className="text-primary hover:underline">
            {item.sourceMeeting.title}
          </Link>
        </Row>
      ) : null}
      <Row label="Due date">
        <span className="flex items-center gap-2">
          <input
            type="date"
            aria-label={`Due date for ${item.reference}`}
            disabled={!editable}
            value={item.dueDate ? item.dueDate.slice(0, 10) : ""}
            onChange={(event) => update({ item, patch: { dueDate: event.target.value || null } })}
            className={selectClass}
          />
        </span>
      </Row>
      <Row label="Complexity">
        <select
          aria-label={`Complexity for ${item.reference}`}
          disabled={!editable}
          value={item.complexity}
          onChange={(event) => update({ item, patch: { complexity: Number(event.target.value) } })}
          className={selectClass}
        >
          {[...new Set([...COMPLEXITY_POINTS, item.complexity])].sort((a, b) => a - b).map((points) => (
            <option key={points} value={points}>
              {points}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Kind">{labelize(item.kind)}</Row>
      <Row label="Created">{formatDateTime(item.createdAt)}</Row>
      <Row label="Updated">{formatDateTime(item.updatedAt)}</Row>
    </dl>
  );

  const links = (
    <>
      {item.dependsOn.length > 0 ? (
        <section aria-labelledby="depends-on">
          <h3 id="depends-on" className="text-[13px] font-semibold">
            Depends on
          </h3>
          <ul className="mt-2 grid gap-1 text-[13px]">
            {item.dependsOn.map((link) => (
              <li key={link.id} className="flex items-center gap-2">
                <Link to={`/engineering/${projectId}/work/${link.id}`} className="font-mono text-[12px] text-primary hover:underline">
                  {link.reference}
                </Link>
                <span className="truncate">{link.title}</span>
                <Badge tone={statusTone(link.status)}>{labelize(link.status)}</Badge>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {item.blocks.length > 0 ? (
        <section aria-labelledby="blocks">
          <h3 id="blocks" className="text-[13px] font-semibold">
            Blocks
          </h3>
          <ul className="mt-2 grid gap-1 text-[13px]">
            {item.blocks.map((link) => (
              <li key={link.id} className="flex items-center gap-2">
                <Link to={`/engineering/${projectId}/work/${link.id}`} className="font-mono text-[12px] text-primary hover:underline">
                  {link.reference}
                </Link>
                <span className="truncate">{link.title}</span>
                <Badge tone={statusTone(link.status)}>{labelize(link.status)}</Badge>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );

  const timelineSection = (
    <section aria-labelledby="timeline-heading" className="grid gap-3">
      <h3 id="timeline-heading" className="text-[13px] font-semibold">
        Activity
      </h3>
      {commentsEnabled ? (
        <form onSubmit={submitComment} className="grid gap-2">
          <label className="sr-only" htmlFor={`comment-${workId}`}>
            Add a comment
          </label>
          <textarea
            id={`comment-${workId}`}
            value={draft}
            rows={3}
            maxLength={5000}
            placeholder="Add a comment"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            className="w-full rounded-control border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-primary"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-neutral">Ctrl+Enter to post</span>
            <Button type="submit" disabled={draft.trim() === ""} className="px-3 py-1.5">
              Comment
            </Button>
          </div>
        </form>
      ) : null}
      <Tabs
        label="Filter activity"
        active={filter}
        onChange={setFilter}
        tabs={[
          { id: "all", label: "All", count: commentCount + historyCount },
          { id: "comments", label: "Comments", count: commentCount },
          { id: "history", label: "History", count: historyCount },
        ]}
      >
        {historyQuery.isError || commentsQuery.isError ? (
          <p role="alert" className="py-3 text-[13px] text-danger-ink">
            Could not load all activity.{" "}
            <button
              type="button"
              className="font-medium underline"
              onClick={() => {
                void historyQuery.refetch();
                void commentsQuery.refetch();
              }}
            >
              Try again
            </button>
          </p>
        ) : historyQuery.isPending || commentsQuery.isPending ? (
          <div className="py-3" aria-busy="true">
            <SkeletonLines lines={4} />
          </div>
        ) : (
          <TimelineList items={filtered} />
        )}
      </Tabs>
    </section>
  );

  const blockedBanner =
    item.status === "BLOCKED" ? (
      <p role="note" className="border-l-2 border-danger bg-danger-soft px-3 py-2 text-[13px] text-danger-ink">
        <span className="font-semibold">Blocked.</span> {item.blockedReason ?? "No reason was recorded."}
      </p>
    ) : null;

  const title = (
    <InlineText
      value={item.title}
      label="title"
      as={layout === "page" ? "h1" : "h3"}
      textClassName={headingClass}
      editable={editable}
      required
      maxLength={200}
      onSave={(title) => update({ item, patch: { title } })}
    />
  );
  const description = (
    <section aria-labelledby="description-heading" className="grid gap-1">
      <h3 id="description-heading" className="text-[13px] font-semibold">
        Description
      </h3>
      <InlineText
        value={item.description ?? ""}
        label="description"
        multiline
        editable={editable}
        maxLength={10000}
        placeholder={editable ? "Add a description" : "No description"}
        textClassName="text-[14px]"
        onSave={(text) => update({ item, patch: { description: text || null } })}
      />
    </section>
  );
  const stages = item.stageTimes.length > 0 ? <StageTimes stages={item.stageTimes} /> : null;

  return (
    <div className={layout === "page" ? "grid min-w-0 max-w-full gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]" : "grid min-w-0 gap-6 p-5"}>
      <div className="grid min-w-0 max-w-full content-start gap-6">
        <header className="grid gap-2">
          <p className="font-mono text-[12px] text-neutral">
            {item.reference} · {labelize(item.kind)}
          </p>
          {title}
        </header>
        {blockedBanner}
        {layout === "panel" ? fields : null}
        {description}
        {links}
        {layout === "panel" ? stages : null}
        {timelineSection}
      </div>
      {layout === "page" ? (
        <aside aria-label="Work item details" className="grid min-w-0 max-w-full content-start gap-6">
          {fields}
          {stages}
        </aside>
      ) : null}
      <BlockDialog
        reference={blocking ? item.reference : null}
        onCancel={() => setBlocking(false)}
        onSubmit={(reason) => {
          setBlocking(false);
          update({ item, patch: { status: "BLOCKED", reason } });
        }}
      />
      {conflictDialog}
    </div>
  );
}
