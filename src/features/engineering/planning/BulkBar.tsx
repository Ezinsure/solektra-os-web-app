import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "../../../components/toast";
import { Button, Modal, TextareaField } from "../../../components/ui";
import { fullName, labelize, PRIORITIES, BUG_STATUSES, TASK_STATUSES, type Person, type WorkItem } from "../../../lib/engineering";
import { apiRequest, ApiError } from "../../../services/api/client";

interface BulkResult {
  updated: string[];
  failed: Array<{ id: string; reference: string | null; message: string }>;
}

interface Change {
  status?: string;
  priority?: string;
  assigneeId?: string | null;
  sprintId?: string | null;
  reason?: string;
}

function omit<T extends object, K extends keyof T>(value: T, key: K): Omit<T, K> {
  const copy = { ...value };
  delete copy[key];
  return copy;
}

const STATUSES = [...new Set([...TASK_STATUSES, ...BUG_STATUSES])];
const selectClass = "rounded-control border border-line bg-surface px-2 py-1.5 text-[13px]";

/** Appears when tickets are selected. Shows what will change, asks to confirm, and reports what could not change. */
export function BulkBar({
  projectId,
  selected,
  onClear,
  onKeepFailed,
  people,
  sprints,
  canAssign,
  canPlan,
}: {
  projectId: string;
  selected: WorkItem[];
  onClear: () => void;
  onKeepFailed: (ids: string[]) => void;
  people: Person[];
  sprints: Array<{ id: string; name: string }>;
  canAssign: boolean;
  canPlan: boolean;
}) {
  const queryClient = useQueryClient();
  const [change, setChange] = useState<Change>({});
  const [reviewing, setReviewing] = useState(false);
  const [report, setReport] = useState<BulkResult | null>(null);
  const names = new Map(selected.map((item) => [item.id, item.reference]));
  const changed = Object.keys(change).filter((key) => key !== "reason").length > 0;

  const apply = useMutation({
    mutationFn: (body: Change & { ids: string[] }) => apiRequest<BulkResult>("/engineering/work/bulk", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (result) => {
      setReviewing(false);
      for (const key of ["planning", "board", "work"]) void queryClient.invalidateQueries({ queryKey: [key] });
      void queryClient.invalidateQueries({ queryKey: ["project", projectId], exact: true });
      void queryClient.invalidateQueries({ queryKey: ["insights", "overview", projectId] });
      if (result.data.failed.length === 0) {
        toast(result.message);
        setChange({});
        onClear();
      } else {
        setReport(result.data);
        onKeepFailed(result.data.failed.map((entry) => entry.id));
      }
    },
    onError: (caught) => {
      setReviewing(false);
      toast(caught instanceof ApiError ? caught.message : "Could not change the tickets. Check your connection and try again.", "error");
    },
  });

  const summary: string[] = [];
  if (change.status) summary.push(`stage to ${labelize(change.status)}`);
  if (change.priority) summary.push(`priority to ${labelize(change.priority)}`);
  if (change.assigneeId !== undefined) summary.push(change.assigneeId === null ? "no assignee" : `assignee to ${fullName(people.find((person) => person.id === change.assigneeId) ?? { firstName: "the chosen", lastName: "person" })}`);
  if (change.sprintId !== undefined) summary.push(change.sprintId === null ? "back to the backlog" : `sprint to ${sprints.find((sprint) => sprint.id === change.sprintId)?.name ?? "the chosen sprint"}`);

  return (
    <div role="region" aria-label="Change selected tickets" className="grid gap-3 border border-primary bg-primary-soft p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{selected.length} selected</span>
        <select aria-label="Change stage" value={change.status ?? ""} onChange={(event) => setChange((current) => ({ ...current, status: event.target.value || undefined }))} className={selectClass}>
          <option value="">Stage</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {labelize(status)}
            </option>
          ))}
        </select>
        <select aria-label="Change priority" value={change.priority ?? ""} onChange={(event) => setChange((current) => ({ ...current, priority: event.target.value || undefined }))} className={selectClass}>
          <option value="">Priority</option>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {labelize(priority)}
            </option>
          ))}
        </select>
        {canAssign ? (
          <select
            aria-label="Change assignee"
            value={change.assigneeId === undefined ? "" : (change.assigneeId ?? "none")}
            onChange={(event) =>
              setChange((current) => {
                const rest = omit(current, "assigneeId");
                return event.target.value === "" ? rest : { ...rest, assigneeId: event.target.value === "none" ? null : event.target.value };
              })
            }
            className={selectClass}
          >
            <option value="">Assignee</option>
            <option value="none">Unassigned</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {fullName(person)}
              </option>
            ))}
          </select>
        ) : null}
        {canPlan ? (
          <select
            aria-label="Change sprint"
            value={change.sprintId === undefined ? "" : (change.sprintId ?? "none")}
            onChange={(event) =>
              setChange((current) => {
                const rest = omit(current, "sprintId");
                return event.target.value === "" ? rest : { ...rest, sprintId: event.target.value === "none" ? null : event.target.value };
              })
            }
            className={selectClass}
          >
            <option value="">Sprint</option>
            <option value="none">Backlog</option>
            {sprints.map((sprint) => (
              <option key={sprint.id} value={sprint.id}>
                {sprint.name}
              </option>
            ))}
          </select>
        ) : null}
        <Button type="button" disabled={!changed} onClick={() => setReviewing(true)}>
          Review change
        </Button>
        <Button type="button" variant="ghost" onClick={onClear}>
          Clear selection
        </Button>
      </div>

      <Modal open={reviewing} title={`Change ${selected.length} ${selected.length === 1 ? "ticket" : "tickets"}?`} size="md" dirty={false} onClose={() => setReviewing(false)} description={`This sets ${summary.join(", ")}. Each ticket records the change in its history.`}>
        <div className="grid gap-4">
          <ul className="max-h-40 overflow-auto border border-line text-[13px]" aria-label="Tickets to change">
            {selected.map((item) => (
              <li key={item.id} className="flex gap-3 border-t border-line px-3 py-1.5 first:border-t-0">
                <span className="font-mono text-[12px]">{item.reference}</span>
                <span className="truncate">{item.title}</span>
              </li>
            ))}
          </ul>
          {change.status === "BLOCKED" ? <TextareaField label="Why are they blocked?" name="reason" required minLength={3} maxLength={500} rows={2} value={change.reason ?? ""} onChange={(event) => setChange((current) => ({ ...current, reason: event.target.value }))} /> : null}
          <p className="text-[12px] text-neutral">A ticket that cannot take the change is left as it is and listed afterwards with the reason.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setReviewing(false)} disabled={apply.isPending}>
              Cancel
            </Button>
            <Button type="button" loading={apply.isPending} loadingLabel="Changing" disabled={change.status === "BLOCKED" && (change.reason?.trim().length ?? 0) < 3} onClick={() => apply.mutate({ ids: selected.map((item) => item.id), ...change })}>
              Change tickets
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={report !== null} title="Some tickets were not changed" size="md" dirty={false} onClose={() => setReport(null)} description={report ? `${report.updated.length} changed. ${report.failed.length} left as they were.` : undefined}>
        {report ? (
          <div className="grid gap-4">
            <table className="w-full text-left text-[13px]">
              <caption className="sr-only">Tickets that could not be changed</caption>
              <thead>
                <tr className="border-b border-line text-neutral">
                  <th scope="col" className="py-2 pr-3 font-medium">Ticket</th>
                  <th scope="col" className="py-2 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody>
                {report.failed.map((entry) => (
                  <tr key={entry.id} className="border-b border-line align-top">
                    <th scope="row" className="py-2 pr-3 font-mono text-[12px] font-medium">{entry.reference ?? names.get(entry.id) ?? "Unknown"}</th>
                    <td className="py-2">{entry.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-end">
              <Button type="button" onClick={() => setReport(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
