import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "../../../components/toast";
import type { WorkItem } from "../../../lib/engineering";
import { apiRequest, ApiError, type ApiSuccess } from "../../../services/api/client";
import { workItemKey } from "../workUpdates";
import { applyMoveToBoard, applyMoveToPlanning } from "./logic";
import type { Board, MoveRequest, Planning } from "./types";

type Snapshot = Array<[readonly unknown[], unknown]>;

function currentVersion(client: QueryClient, projectId: string, id: string, fallback: number): number {
  for (const [, board] of client.getQueriesData<ApiSuccess<Board>>({ queryKey: ["board", projectId] })) {
    const found = board?.data.items.find((entry) => entry.id === id);
    if (found) return found.version;
  }
  const planning = client.getQueryData<ApiSuccess<Planning>>(["planning", projectId]);
  const found = [...(planning?.data.sprints.flatMap((sprint) => sprint.items) ?? []), ...(planning?.data.backlog ?? [])].find((entry) => entry.id === id);
  return found?.version ?? fallback;
}

/**
 * Moves a ticket to another stage or sprint and to a position in its list. The screen shows the result at
 * once. The server then changes the ticket (checking its version and the workflow rules, and recording
 * history) and stores the new position. If either step fails, the screen goes back to how it was.
 * Moves are sent one after another so a quick second drag never uses an old version.
 */
export function useMoveWork(projectId: string) {
  const queryClient = useQueryClient();

  const mutation = useMutation<ApiSuccess<WorkItem> | null, Error, MoveRequest, { snapshot: Snapshot }>({
    scope: { id: "work-moves" },
    mutationFn: async (request) => {
      let result: ApiSuccess<WorkItem> | null = null;
      if (Object.keys(request.patch).length > 0) {
        const version = currentVersion(queryClient, projectId, request.item.id, request.item.version);
        result = await apiRequest<WorkItem>(`/engineering/work/${request.item.id}`, {
          method: "PATCH",
          body: JSON.stringify({ ...request.patch, version }),
        });
      }
      await apiRequest(`/engineering/work/${request.item.id}/rank`, { method: "POST", body: JSON.stringify(request.anchor) });
      return result;
    },
    onMutate: async (request) => {
      await queryClient.cancelQueries({ queryKey: ["board", projectId] });
      await queryClient.cancelQueries({ queryKey: ["planning", projectId] });
      const snapshot: Snapshot = [
        ...queryClient.getQueriesData({ queryKey: ["board", projectId] }),
        ...queryClient.getQueriesData({ queryKey: ["planning", projectId] }),
      ];
      queryClient.setQueriesData<ApiSuccess<Board>>({ queryKey: ["board", projectId] }, (board) => (board ? { ...board, data: applyMoveToBoard(board.data, request) } : board));
      queryClient.setQueriesData<ApiSuccess<Planning>>({ queryKey: ["planning", projectId] }, (planning) => (planning ? { ...planning, data: applyMoveToPlanning(planning.data, request) } : planning));
      return { snapshot };
    },
    onSuccess: (result, request) => {
      if (!result) return;
      // Keep the version the server issued, so the next move of this ticket is not mistaken for a conflict.
      const fresh = result.data;
      queryClient.setQueriesData<ApiSuccess<Board>>({ queryKey: ["board", projectId] }, (board) =>
        board ? { ...board, data: { ...board.data, items: board.data.items.map((entry) => (entry.id === request.item.id ? { ...entry, version: fresh.version } : entry)) } } : board,
      );
      queryClient.setQueriesData<ApiSuccess<Planning>>({ queryKey: ["planning", projectId] }, (planning) =>
        planning
          ? {
              ...planning,
              data: {
                ...planning.data,
                backlog: planning.data.backlog.map((entry) => (entry.id === request.item.id ? { ...entry, version: fresh.version } : entry)),
                sprints: planning.data.sprints.map((sprint) => ({ ...sprint, items: sprint.items.map((entry) => (entry.id === request.item.id ? { ...entry, version: fresh.version } : entry)) })),
              },
            }
          : planning,
      );
    },
    onError: (error, _request, context) => {
      for (const [key, data] of context?.snapshot ?? []) queryClient.setQueryData(key, data);
      if (error instanceof ApiError && error.code === "VERSION_CONFLICT") {
        toast("Someone else changed this ticket first. The board shows its latest state.", "warning");
      } else {
        toast(error instanceof ApiError ? error.message : "Could not move the ticket. Check your connection and try again.", "error");
      }
    },
    onSettled: (_result, _error, request) => {
      void queryClient.invalidateQueries({ queryKey: ["board", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["planning", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["project", projectId], exact: true });
      void queryClient.invalidateQueries({ queryKey: ["insights", "overview", projectId] });
      void queryClient.invalidateQueries({ queryKey: ["work"] });
      void queryClient.invalidateQueries({ queryKey: workItemKey(request.item.id), exact: true });
      void queryClient.invalidateQueries({ queryKey: [...workItemKey(request.item.id), "history"] });
    },
  });

  return { move: (request: MoveRequest) => mutation.mutate(request), moving: mutation.isPending };
}
