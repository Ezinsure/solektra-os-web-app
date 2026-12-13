import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "../../components/toast";
import type { WorkItem } from "../../lib/engineering";
import { apiRequest, ApiError, type ApiSuccess } from "../../services/api/client";
import { ConflictDialog } from "./ConflictDialog";
import {
  applyPatch,
  cachedItem,
  describePatch,
  inversePatch,
  isReversible,
  updateItemCaches,
  workItemKey,
  type Conflict,
  type WorkChange,
} from "./workUpdates";

interface Context {
  previous: WorkItem;
}

/**
 * Saves a change to a ticket with an optimistic update.
 *
 * The screen shows the new value at once. If the server refuses it, the old value returns and an error
 * is shown. If someone else changed the ticket first, a dialog shows both versions. Changes to the same
 * ticket are sent one after another, each with the newest version, so quick successive edits never
 * conflict with each other.
 */
export function useWorkUpdate(projectId: string): { update: (change: WorkChange) => void; conflictDialog: ReactNode } {
  const queryClient = useQueryClient();
  const [conflict, setConflict] = useState<Conflict | null>(null);

  const mutation = useMutation<ApiSuccess<WorkItem>, Error, WorkChange, Context>({
    scope: { id: "work-updates" },
    mutationFn: (change) => {
      const version = cachedItem(queryClient, change.item.id)?.version ?? change.item.version;
      return apiRequest<WorkItem>(`/engineering/work/${change.item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...change.patch, version }),
      });
    },
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: ["work"] });
      await queryClient.cancelQueries({ queryKey: workItemKey(change.item.id), exact: true });
      const previous = cachedItem(queryClient, change.item.id) ?? change.item;
      updateItemCaches(queryClient, change.item.id, (item) => applyPatch(item, change.patch, change.assignee));
      return { previous };
    },
    onSuccess: (result, change, context) => {
      updateItemCaches(queryClient, change.item.id, (item) => ({ ...item, ...result.data }));
      const id = change.item.id;
      void queryClient.invalidateQueries({ queryKey: ["project", projectId], exact: true });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["insights", "overview", projectId] });
      void queryClient.invalidateQueries({ queryKey: [...workItemKey(id), "history"] });
      if (change.quiet) return;
      const message = describePatch(result.data.reference, change.patch, change.assignee);
      if (!change.isUndo && isReversible(change.patch) && context) {
        const before = context.previous;
        toast(message, "success", {
          action: {
            label: "Undo",
            onClick: () => mutation.mutate({ item: result.data, patch: inversePatch(before, change.patch), assignee: before.assignee, isUndo: true }),
          },
        });
      } else {
        toast(message);
      }
    },
    onError: (error, change, context) => {
      const id = change.item.id;
      if (error instanceof ApiError && error.code === "VERSION_CONFLICT" && error.data) {
        const current = error.data as WorkItem;
        updateItemCaches(queryClient, id, (item) => ({ ...item, ...current }));
        setConflict({ change, current });
      } else {
        if (context) updateItemCaches(queryClient, id, (item) => ({ ...item, ...context.previous }));
        toast(error instanceof ApiError ? error.message : "Could not save the change. Check your connection and try again.", "error");
      }
      void queryClient.invalidateQueries({ queryKey: ["work"] });
      void queryClient.invalidateQueries({ queryKey: workItemKey(id), exact: true });
    },
  });

  const conflictDialog = conflict ? (
    <ConflictDialog
      conflict={conflict}
      onKeepMine={() => {
        const { change, current } = conflict;
        setConflict(null);
        mutation.mutate({ ...change, item: current });
      }}
      onUseCurrent={() => setConflict(null)}
    />
  ) : null;

  return { update: (change) => mutation.mutate(change), conflictDialog };
}
