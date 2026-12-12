import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { SkeletonLines } from "../../../components/Skeleton";
import { toast } from "../../../components/toast";
import { Badge, Button, Modal, statusTone } from "../../../components/ui";
import { fullName, labelize } from "../../../lib/engineering";
import { formatDateTime } from "../../../lib/format";
import { apiRequest, ApiError } from "../../../services/api/client";
import { CreateTaskDialog } from "./CreateTaskDialog";
import { DocView } from "./DocView";
import { RichEditor } from "./RichEditor";
import { POINT_KINDS, type Doc, type PointKind, type SummaryPoint, type SummarySection } from "./types";
import { useSummary } from "./useSummary";

const kindTone = { NOTE: "neutral", DECISION: "primary", ACTION: "amber" } as const;

interface Conflict {
  point: SummaryPoint;
  mine: Doc;
  kind: PointKind;
  current: SummaryPoint | null;
}

function conflictOf(error: unknown): { current: SummaryPoint | null } | null {
  if (error instanceof ApiError && error.status === 409 && error.code === "VERSION_CONFLICT") return { current: (error.data as SummaryPoint | null) ?? null };
  return null;
}

function ConflictDialog({ conflict, onKeepMine, onUseTheirs }: { conflict: Conflict; onKeepMine: () => void; onUseTheirs: () => void }) {
  return (
    <Modal open title="This point was changed" size="lg" onClose={onUseTheirs} description="Someone else saved this point while you were editing it. Your text was not saved.">
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <section aria-label="Your text">
            <h3 className="mb-1 text-[13px] font-semibold">Your text</h3>
            <div className="border border-line bg-cloud p-3"><DocView doc={conflict.mine} /></div>
          </section>
          <section aria-label="Their text">
            <h3 className="mb-1 text-[13px] font-semibold">Current text</h3>
            <div className="border border-line p-3">{conflict.current ? <DocView doc={conflict.current.content} /> : <p className="text-[13px] text-neutral">This point was removed.</p>}</div>
          </section>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onUseTheirs}>Use the current text</Button>
          {conflict.current ? <Button type="button" onClick={onKeepMine}>Replace it with mine</Button> : null}
        </div>
      </div>
    </Modal>
  );
}

function PointBlock({
  point,
  meetingId,
  canCreateTickets,
  onCreateTask,
  onMove,
  first,
  last,
}: {
  point: SummaryPoint;
  meetingId: string;
  canCreateTickets: boolean;
  onCreateTask: (point: SummaryPoint) => void;
  onMove: (point: SummaryPoint, delta: number) => void;
  first: boolean;
  last: boolean;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["summary", meetingId] });

  const save = useMutation({
    mutationFn: (input: { doc: Doc; kind: PointKind; version: number }) =>
      apiRequest(`/meetings/summary/points/${point.id}`, { method: "PATCH", body: JSON.stringify({ version: input.version, kind: input.kind, content: input.doc }) }),
    onSuccess: () => {
      setEditing(false);
      setConflict(null);
      toast("Point saved.");
      refresh();
    },
    onError: (caught, input) => {
      const found = conflictOf(caught);
      if (found) setConflict({ point, mine: input.doc, kind: input.kind, current: found.current });
      else toast(caught instanceof ApiError ? caught.message : "Could not save the point.", "error");
    },
  });
  const remove = useMutation({
    mutationFn: () => apiRequest(`/meetings/summary/points/${point.id}`, { method: "DELETE" }),
    onSuccess: () => {
      setRemoving(false);
      toast("Point removed.");
      refresh();
    },
    onError: (caught) => {
      setRemoving(false);
      toast(caught instanceof ApiError ? caught.message : "Could not remove the point.", "error");
    },
  });
  const [kind, setKind] = useState<PointKind>(point.kind);

  return (
    <li className="grid gap-2 py-3" data-testid="point">
      {editing ? (
        <div className="grid gap-2">
          <label className="flex items-center gap-2 text-[13px]">
            <span className="font-medium">Type</span>
            <select value={kind} onChange={(event) => setKind(event.target.value as PointKind)} className="rounded-control border border-line bg-surface px-2 py-1 text-[13px]">
              {POINT_KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <RichEditor
            label="Point text"
            initial={point.content}
            saving={save.isPending}
            onCancel={() => setEditing(false)}
            onSave={(doc) => save.mutate({ doc, kind, version: point.version })}
          />
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="grid min-w-0 flex-1 gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={kindTone[point.kind]}>{POINT_KINDS.find((item) => item.value === point.kind)?.label}</Badge>
                <span className="text-[12px] text-neutral">
                  {fullName(point.author)} · {formatDateTime(point.updatedAt)}
                  {point.version > 1 ? " · edited" : ""}
                </span>
              </div>
              <DocView doc={point.content} />
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-1">
              {point.canEdit ? (
                <>
                  <Button type="button" variant="ghost" aria-label="Move point up" disabled={first} onClick={() => onMove(point, -1)}><ArrowUp size={14} /></Button>
                  <Button type="button" variant="ghost" aria-label="Move point down" disabled={last} onClick={() => onMove(point, 1)}><ArrowDown size={14} /></Button>
                  <Button type="button" variant="ghost" aria-label="Edit point" onClick={() => { setKind(point.kind); setEditing(true); }}>Edit</Button>
                  <Button type="button" variant="ghost" aria-label="Remove point" onClick={() => setRemoving(true)}>Remove</Button>
                </>
              ) : null}
              {canCreateTickets ? <Button type="button" variant="secondary" aria-label="Create a task from this point" onClick={() => onCreateTask(point)}>Create task</Button> : null}
            </div>
          </div>
          {point.work.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Tasks from this point">
              {point.work.map((ticket) => (
                <li key={ticket.id} className="flex items-center gap-2 border border-line px-2 py-1 text-[12px]">
                  <Link to={`/engineering/${ticket.projectId}/work/${ticket.id}`} className="font-mono font-medium text-primary hover:underline">
                    {ticket.project.key}-{ticket.number}
                  </Link>
                  <span className="max-w-[22ch] truncate">{ticket.title}</span>
                  <Badge tone={statusTone(ticket.status)}>{labelize(ticket.status)}</Badge>
                  {ticket.assignee ? <span className="text-neutral">{fullName(ticket.assignee)}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
      <ConfirmDialog open={removing} title="Remove this point?" description="The point and its saved versions are deleted. Tasks already created from it stay." confirmLabel="Remove point" busy={remove.isPending} onCancel={() => setRemoving(false)} onConfirm={() => remove.mutate()} />
      {conflict ? (
        <ConflictDialog
          conflict={conflict}
          onUseTheirs={() => {
            setConflict(null);
            setEditing(false);
            refresh();
          }}
          onKeepMine={() => conflict.current && save.mutate({ doc: conflict.mine, kind: conflict.kind, version: conflict.current.version })}
        />
      ) : null}
    </li>
  );
}

function AddPoint({ section, meetingId }: { section: SummarySection; meetingId: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PointKind>("NOTE");
  const add = useMutation({
    mutationFn: (doc: Doc) => apiRequest(`/meetings/summary/sections/${section.id}/points`, { method: "POST", body: JSON.stringify({ kind, content: doc }) }),
    onSuccess: () => {
      setOpen(false);
      setKind("NOTE");
      void queryClient.invalidateQueries({ queryKey: ["summary", meetingId] });
    },
    onError: (caught) => toast(caught instanceof ApiError ? caught.message : "Could not add the point.", "error"),
  });
  if (!open) {
    return (
      <Button type="button" variant="ghost" aria-label={`Add a point to ${section.title}`} onClick={() => setOpen(true)}>
        <Plus size={14} /> Add point
      </Button>
    );
  }
  return (
    <div className="grid gap-2 py-2">
      <label className="flex items-center gap-2 text-[13px]">
        <span className="font-medium">Type</span>
        <select value={kind} onChange={(event) => setKind(event.target.value as PointKind)} className="rounded-control border border-line bg-surface px-2 py-1 text-[13px]">
          {POINT_KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <RichEditor label={`New point in ${section.title}`} initial={null} saving={add.isPending} saveLabel="Add point" onCancel={() => setOpen(false)} onSave={(doc) => add.mutate(doc)} />
    </div>
  );
}

function SectionBlock({
  section,
  meetingId,
  canCreateTickets,
  onCreateTask,
  index,
  count,
}: {
  section: SummarySection;
  meetingId: string;
  canCreateTickets: boolean;
  onCreateTask: (point: SummaryPoint) => void;
  index: number;
  count: number;
}) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["summary", meetingId] });
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const patchSection = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiRequest(`/meetings/summary/sections/${section.id}`, { method: "PATCH", body: JSON.stringify({ version: section.version, ...body }) }),
    onSuccess: () => {
      setRenaming(false);
      refresh();
    },
    onError: (caught) => {
      toast(caught instanceof ApiError ? caught.message : "Could not save the section.", "error");
      refresh();
    },
  });
  const removeSection = useMutation({
    mutationFn: () => apiRequest(`/meetings/summary/sections/${section.id}`, { method: "DELETE" }),
    onSuccess: () => {
      setRemoving(false);
      toast("Section removed.");
      refresh();
    },
    onError: (caught) => {
      setRemoving(false);
      toast(caught instanceof ApiError ? caught.message : "Could not remove the section.", "error");
    },
  });
  const movePoint = useMutation({
    mutationFn: ({ point, position }: { point: SummaryPoint; position: number }) => apiRequest(`/meetings/summary/points/${point.id}`, { method: "PATCH", body: JSON.stringify({ version: point.version, position }) }),
    onSuccess: refresh,
    onError: () => refresh(),
  });

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title") ?? "").trim();
    if (title && title !== section.title) patchSection.mutate({ title });
    else setRenaming(false);
  }

  return (
    <section aria-label={section.title} className="border-t border-line py-4 first:border-t-0">
      <header className="flex flex-wrap items-center justify-between gap-2">
        {renaming ? (
          <form onSubmit={rename} className="flex items-center gap-2">
            <input name="title" aria-label="Section title" defaultValue={section.title} maxLength={200} autoFocus className="rounded-control border border-line bg-surface px-2 py-1 text-[15px] font-semibold" />
            <Button type="submit" loading={patchSection.isPending} loadingLabel="Saving">Save</Button>
            <Button type="button" variant="secondary" onClick={() => setRenaming(false)}>Cancel</Button>
          </form>
        ) : (
          <h3 className="text-[15px] font-semibold">{section.title}</h3>
        )}
        {section.canManage && !renaming ? (
          <div className="flex gap-1">
            <Button type="button" variant="ghost" aria-label={`Move ${section.title} up`} disabled={index === 0} onClick={() => patchSection.mutate({ position: index - 1 })}><ArrowUp size={14} /></Button>
            <Button type="button" variant="ghost" aria-label={`Move ${section.title} down`} disabled={index === count - 1} onClick={() => patchSection.mutate({ position: index + 1 })}><ArrowDown size={14} /></Button>
            <Button type="button" variant="ghost" aria-label={`Rename ${section.title}`} onClick={() => setRenaming(true)}>Rename</Button>
            <Button type="button" variant="ghost" aria-label={`Remove ${section.title}`} onClick={() => setRemoving(true)}>Remove</Button>
          </div>
        ) : null}
      </header>
      {section.points.length === 0 ? <p className="py-3 text-[13px] text-neutral">No points yet.</p> : null}
      <ul className="divide-y divide-line">
        {section.points.map((point, position) => (
          <PointBlock
            key={point.id}
            point={point}
            meetingId={meetingId}
            canCreateTickets={canCreateTickets}
            onCreateTask={onCreateTask}
            first={position === 0}
            last={position === section.points.length - 1}
            onMove={(target, delta) => movePoint.mutate({ point: target, position: position + delta })}
          />
        ))}
      </ul>
      <AddPoint section={section} meetingId={meetingId} />
      <ConfirmDialog open={removing} title={`Remove "${section.title}"?`} description="The section and all of its points are deleted. Tasks already created from them stay." confirmLabel="Remove section" busy={removeSection.isPending} onCancel={() => setRemoving(false)} onConfirm={() => removeSection.mutate()} />
    </section>
  );
}

/** The shared summary of a meeting. Everyone in the department can write. */
export function SummaryTab({ meetingId, projectId }: { meetingId: string; projectId: string | null }) {
  const queryClient = useQueryClient();
  const summary = useSummary(meetingId);
  const [taskFor, setTaskFor] = useState<SummaryPoint | null>(null);
  const addSection = useMutation({
    mutationFn: (title: string) => apiRequest(`/meetings/${meetingId}/summary/sections`, { method: "POST", body: JSON.stringify({ title }) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["summary", meetingId] }),
    onError: (caught) => toast(caught instanceof ApiError ? caught.message : "Could not add the section.", "error"),
  });

  if (summary.isPending) return <div aria-busy="true" aria-label="Loading summary"><SkeletonLines lines={4} /></div>;
  if (summary.isError || !summary.data) return <p role="alert" className="py-6 text-[14px] text-danger-ink">The summary could not be loaded. Check your connection and try again.</p>;

  const data = summary.data.data;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title") ?? "").trim();
    if (!title) return;
    addSection.mutate(title, { onSuccess: () => form.reset() });
  }

  return (
    <div className="grid gap-2">
      {data.sections.length === 0 ? (
        <p className="py-6 text-[14px] text-neutral">Nothing has been written yet. Add a section, such as "Decisions" or "Next steps", then add points to it.</p>
      ) : null}
      {data.sections.map((section, index) => (
        <SectionBlock key={section.id} section={section} meetingId={meetingId} canCreateTickets={data.canCreateTickets} onCreateTask={setTaskFor} index={index} count={data.sections.length} />
      ))}
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <label htmlFor="new-section" className="text-[13px] font-medium">Add a section</label>
        <input id="new-section" name="title" maxLength={200} placeholder="Section title" className="min-w-[14rem] rounded-control border border-line bg-surface px-3 py-2 text-[13px]" />
        <Button type="submit" loading={addSection.isPending} loadingLabel="Adding">Add section</Button>
      </form>
      {taskFor ? <CreateTaskDialog meetingProjectId={projectId} point={taskFor} onClose={() => setTaskFor(null)} /> : null}
    </div>
  );
}
