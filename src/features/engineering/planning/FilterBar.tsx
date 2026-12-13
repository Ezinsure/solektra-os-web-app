import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { toast } from "../../../components/toast";
import { Button, Field, Modal } from "../../../components/ui";
import { fullName, labelize, PRIORITIES, type Person } from "../../../lib/engineering";
import { apiRequest, ApiError } from "../../../services/api/client";
import { hasFilters, toggleQuick } from "./logic";
import { viewsQuery } from "./queries";
import type { QuickFilter, SavedView, ViewFilters } from "./types";

const QUICK: Array<{ id: QuickFilter; label: string }> = [
  { id: "mine", label: "My work" },
  { id: "blocked", label: "Blocked" },
  { id: "overdue", label: "Overdue" },
  { id: "unassigned", label: "Unassigned" },
];

const selectClass = "rounded-control border border-line bg-surface px-2 py-1.5 text-[13px]";

/** Search, quick filters, and saved views for the board and backlog. Filtering happens on the loaded tickets. */
export function FilterBar({ projectId, filters, onChange, people }: { projectId: string; filters: ViewFilters; onChange: (next: ViewFilters) => void; people: Person[] }) {
  const queryClient = useQueryClient();
  const views = useQuery(viewsQuery(projectId));
  const saved = views.data?.data ?? [];
  const [applied, setApplied] = useState("");
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<SavedView | null>(null);
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: (name: string) => apiRequest<SavedView>(`/engineering/projects/${projectId}/views`, { method: "POST", body: JSON.stringify({ name, filters }) }),
    onSuccess: (result) => {
      setSaving(false);
      setError("");
      setApplied(result.data.id);
      toast("View saved.");
      void queryClient.invalidateQueries({ queryKey: ["views", projectId] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not save the view."),
  });
  const remove = useMutation({
    mutationFn: (view: SavedView) => apiRequest(`/engineering/views/${view.id}`, { method: "DELETE" }),
    onSuccess: () => {
      setRemoving(null);
      setApplied("");
      toast("View deleted.");
      void queryClient.invalidateQueries({ queryKey: ["views", projectId] });
    },
    onError: (caught) => {
      setRemoving(null);
      toast(caught instanceof ApiError ? caught.message : "Could not delete the view.", "error");
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (name) save.mutate(name);
  }

  function apply(id: string) {
    setApplied(id);
    const view = saved.find((entry) => entry.id === id);
    if (view) onChange({ ...view.filters });
  }

  function change(next: ViewFilters) {
    setApplied("");
    onChange(next);
  }

  const active = hasFilters(filters);

  return (
    <div className="grid gap-3 border-b border-line pb-3" role="search" aria-label="Filter tickets">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Search tickets"
          placeholder="Search tickets"
          value={filters.search ?? ""}
          onChange={(event) => change({ ...filters, search: event.target.value })}
          className="min-w-[12rem] rounded-control border border-line bg-surface px-3 py-1.5 text-[13px]"
        />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Quick filters">
          {QUICK.map((quick) => {
            const on = filters.quick?.includes(quick.id) ?? false;
            return (
              <button
                key={quick.id}
                type="button"
                aria-pressed={on}
                onClick={() => change(toggleQuick(filters, quick.id))}
                className={`rounded-control border px-2.5 py-1.5 text-[13px] font-medium ${on ? "border-primary bg-primary-soft text-primary" : "border-line bg-surface text-neutral hover:bg-cloud hover:text-ink"}`}
              >
                {quick.label}
              </button>
            );
          })}
        </div>
        <select aria-label="Kind" value={filters.kind ?? ""} onChange={(event) => change({ ...filters, kind: event.target.value || undefined })} className={selectClass}>
          <option value="">All kinds</option>
          <option value="TASK">Tasks</option>
          <option value="BUG">Bugs</option>
        </select>
        <select aria-label="Priority" value={filters.priority ?? ""} onChange={(event) => change({ ...filters, priority: event.target.value || undefined })} className={selectClass}>
          <option value="">All priorities</option>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {labelize(priority)}
            </option>
          ))}
        </select>
        <select aria-label="Assignee" value={filters.assigneeId ?? ""} onChange={(event) => change({ ...filters, assigneeId: event.target.value || undefined })} className={selectClass}>
          <option value="">Anyone</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {fullName(person)}
            </option>
          ))}
        </select>
        {active ? (
          <Button type="button" variant="ghost" onClick={() => change({ density: filters.density })}>
            Clear filters
          </Button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Saved views" value={applied} onChange={(event) => apply(event.target.value)} className={selectClass}>
          <option value="">Saved views</option>
          {saved.map((view) => (
            <option key={view.id} value={view.id}>
              {view.name}
            </option>
          ))}
        </select>
        <Button type="button" variant="secondary" onClick={() => setSaving(true)}>
          Save current view
        </Button>
        {applied ? (
          <Button type="button" variant="ghost" onClick={() => setRemoving(saved.find((view) => view.id === applied) ?? null)}>
            Delete view
          </Button>
        ) : null}
        <div className="ml-auto flex items-center gap-1" role="group" aria-label="Density">
          {(["comfortable", "compact"] as const).map((density) => (
            <button
              key={density}
              type="button"
              aria-pressed={(filters.density ?? "comfortable") === density}
              onClick={() => onChange({ ...filters, density })}
              className={`rounded-control border px-2.5 py-1.5 text-[13px] ${(filters.density ?? "comfortable") === density ? "border-primary bg-primary-soft text-primary" : "border-line text-neutral hover:bg-cloud"}`}
            >
              {labelize(density)}
            </button>
          ))}
        </div>
      </div>
      <Modal open={saving} title="Save this view" size="sm" onClose={() => setSaving(false)} error={error} description="Your filters and density are saved for you only.">
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Name" name="name" required maxLength={60} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSaving(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending} loadingLabel="Saving">
              Save view
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={removing !== null}
        title={`Delete "${removing?.name ?? ""}"?`}
        description="Only the saved filters are deleted. No tickets change."
        confirmLabel="Delete view"
        busy={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </div>
  );
}
