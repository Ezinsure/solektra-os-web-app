import { Button, Modal } from "../../components/ui";
import { toast } from "../../components/toast";
import { formatDate } from "../../lib/format";
import { fullName, labelize, type WorkItem, type WorkPatch } from "../../lib/engineering";
import type { Conflict } from "./workUpdates";

interface Row {
  field: string;
  mine: string;
  current: string;
  /** Free text the user typed. It is shown in full and can be copied, so it is never lost. */
  text?: boolean;
}

function rowsFor(patch: WorkPatch, assigneeName: string | null, current: WorkItem): Row[] {
  const rows: Row[] = [];
  if (patch.title !== undefined) rows.push({ field: "Title", mine: patch.title, current: current.title, text: true });
  if (patch.description !== undefined) rows.push({ field: "Description", mine: patch.description ?? "", current: current.description ?? "", text: true });
  if (patch.status !== undefined) rows.push({ field: "Status", mine: labelize(patch.status), current: labelize(current.status) });
  if (patch.priority !== undefined) rows.push({ field: "Priority", mine: labelize(patch.priority), current: labelize(current.priority) });
  if (patch.assigneeId !== undefined) {
    rows.push({
      field: "Assignee",
      mine: patch.assigneeId === null ? "Unassigned" : (assigneeName ?? "Selected person"),
      current: current.assignee ? fullName(current.assignee) : "Unassigned",
    });
  }
  if (patch.dueDate !== undefined) {
    rows.push({ field: "Due date", mine: patch.dueDate ? formatDate(patch.dueDate) : "None", current: current.dueDate ? formatDate(current.dueDate) : "None" });
  }
  if (patch.complexity !== undefined) rows.push({ field: "Complexity", mine: String(patch.complexity), current: String(current.complexity) });
  return rows;
}

/** Shown when someone else changed a ticket first. Offers to keep the user's change or take the current one. */
export function ConflictDialog({ conflict, onKeepMine, onUseCurrent }: { conflict: Conflict; onKeepMine: () => void; onUseCurrent: () => void }) {
  const { change, current } = conflict;
  const rows = rowsFor(change.patch, change.assignee ? fullName(change.assignee) : null, current);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied your text.", "info");
    } catch {
      toast("Could not copy. Select the text and copy it manually.", "warning");
    }
  }

  return (
    <Modal
      open
      title="This work item was changed"
      size="lg"
      onClose={onUseCurrent}
      description={`${current.reference} was changed by someone else while you were editing it. Your change was not saved.`}
    >
      <div className="grid gap-4">
        <table className="w-full text-left text-[13px]">
          <caption className="sr-only">Your change compared with the current version</caption>
          <thead>
            <tr className="border-b border-line text-neutral">
              <th scope="col" className="py-2 pr-3 font-medium">Field</th>
              <th scope="col" className="py-2 pr-3 font-medium">Your change</th>
              <th scope="col" className="py-2 font-medium">Current</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.field} className="border-b border-line align-top">
                <th scope="row" className="py-2 pr-3 font-medium">{row.field}</th>
                <td className="py-2 pr-3">
                  {row.text ? (
                    <>
                      <textarea
                        readOnly
                        aria-label={`Your ${row.field.toLowerCase()}`}
                        value={row.mine}
                        rows={3}
                        className="w-full rounded-control border border-line bg-cloud px-2 py-1 text-[13px]"
                      />
                      <button type="button" onClick={() => void copy(row.mine)} className="mt-1 text-[12px] font-medium text-primary hover:underline">
                        Copy my text
                      </button>
                    </>
                  ) : (
                    row.mine
                  )}
                </td>
                <td className="whitespace-pre-wrap py-2">{row.current}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onUseCurrent}>
            Use the current version
          </Button>
          <Button type="button" onClick={onKeepMine}>
            Apply my change
          </Button>
        </div>
      </div>
    </Modal>
  );
}
