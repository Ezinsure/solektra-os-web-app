import type { ReactNode } from "react";
import { Avatar } from "../../components/Avatar";
import { Badge, statusTone } from "../../components/ui";
import { formatDate, formatDateTime, timeAgo } from "../../lib/format";
import { fullName, labelize, type CommentEntry, type HistoryEntry } from "../../lib/engineering";

export type TimelineItem =
  | { kind: "history"; id: string; at: string; entry: HistoryEntry }
  | { kind: "comment"; id: string; at: string; comment: CommentEntry };

/** Comments and history in one list, newest first. */
export function mergeTimeline(history: HistoryEntry[], comments: CommentEntry[]): TimelineItem[] {
  const items: TimelineItem[] = [
    ...history.map((entry) => ({ kind: "history" as const, id: `h-${entry.id}`, at: entry.createdAt, entry })),
    ...comments.map((comment) => ({ kind: "comment" as const, id: `c-${comment.id}`, at: comment.createdAt, comment })),
  ];
  return items.sort((left, right) => (left.at === right.at ? right.id.localeCompare(left.id) : right.at.localeCompare(left.at)));
}

function Stage({ value }: { value: string | null }) {
  return value ? <Badge tone={statusTone(value)}>{labelize(value)}</Badge> : <span className="text-neutral">none</span>;
}

function Strong({ children }: { children: ReactNode }) {
  return <span className="font-medium">{children}</span>;
}

/** What happened, written as a sentence that follows the person's name. */
export function describeEntry(entry: HistoryEntry): ReactNode {
  switch (entry.type) {
    case "CREATED":
      return <>created this work item in <Stage value={entry.toValue} />.</>;
    case "STATUS":
      return (
        <>
          moved this from <Stage value={entry.fromValue} /> to <Stage value={entry.toValue} />.
        </>
      );
    case "ASSIGNEE":
      if (entry.toUser) {
        return entry.fromUser ? (
          <>
            reassigned this from <Strong>{fullName(entry.fromUser)}</Strong> to <Strong>{fullName(entry.toUser)}</Strong>.
          </>
        ) : (
          <>
            assigned this to <Strong>{fullName(entry.toUser)}</Strong>.
          </>
        );
      }
      return entry.fromUser ? (
        <>
          removed <Strong>{fullName(entry.fromUser)}</Strong> as the assignee.
        </>
      ) : (
        <>cleared the assignee.</>
      );
    case "PRIORITY":
      return (
        <>
          changed the priority from <Strong>{entry.fromValue ? labelize(entry.fromValue) : "none"}</Strong> to <Strong>{entry.toValue ? labelize(entry.toValue) : "none"}</Strong>.
        </>
      );
    case "DUE_DATE":
      return entry.toValue ? (
        <>
          set the due date to <Strong>{formatDate(entry.toValue)}</Strong>
          {entry.fromValue ? <> (was {formatDate(entry.fromValue)})</> : null}.
        </>
      ) : (
        <>removed the due date.</>
      );
    case "COMPLEXITY":
      return (
        <>
          changed the complexity from <Strong>{entry.fromValue}</Strong> to <Strong>{entry.toValue}</Strong>.
        </>
      );
    case "TITLE":
      return (
        <>
          renamed this from <Strong>&ldquo;{entry.fromValue}&rdquo;</Strong> to <Strong>&ldquo;{entry.toValue}&rdquo;</Strong>.
        </>
      );
    case "SPRINT":
      if (entry.fromValue && entry.toValue) {
        return (
          <>
            moved this from <Strong>{entry.fromValue}</Strong> to <Strong>{entry.toValue}</Strong>.
          </>
        );
      }
      return entry.toValue ? (
        <>
          added this to <Strong>{entry.toValue}</Strong>.
        </>
      ) : (
        <>
          removed this from <Strong>{entry.fromValue ?? "its sprint"}</Strong>.
        </>
      );
  }
}

function When({ at }: { at: string }) {
  return (
    <time dateTime={at} title={formatDateTime(at)} className="text-[12px] text-neutral">
      {timeAgo(at)}
    </time>
  );
}

export function TimelineList({ items }: { items: TimelineItem[] }) {
  if (items.length === 0) {
    return <p className="py-4 text-[13px] text-neutral">Nothing here yet.</p>;
  }
  return (
    <ol className="grid" aria-label="Timeline">
      {items.map((item) => {
        if (item.kind === "comment") {
          const { comment } = item;
          const pending = comment.id.startsWith("pending-");
          return (
            <li key={item.id} className={`flex gap-3 border-t border-line py-3 ${pending ? "opacity-60" : ""}`}>
              <Avatar firstName={comment.author.firstName} lastName={comment.author.lastName} id={comment.author.id} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
                  <Strong>{fullName(comment.author)}</Strong>
                  <span className="text-neutral">commented</span>
                  {pending ? <span className="text-[12px] text-neutral">Sending</span> : <When at={comment.createdAt} />}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-[14px]">{comment.body}</p>
              </div>
            </li>
          );
        }
        const { entry } = item;
        return (
          <li key={item.id} className="flex gap-3 border-t border-line py-3">
            <Avatar firstName={entry.actor.firstName} lastName={entry.actor.lastName} id={entry.actor.id} size="sm" />
            <div className="min-w-0 flex-1 text-[13px]">
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <Strong>{fullName(entry.actor)}</Strong>
                <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">{describeEntry(entry)}</span>
              </p>
              {entry.reason ? <p className="mt-1 text-neutral">Reason: {entry.reason}</p> : null}
              <p className="mt-0.5">
                <When at={entry.createdAt} />
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
