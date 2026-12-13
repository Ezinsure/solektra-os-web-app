import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "../../../services/api/client";
import type { Board, Planning, SavedView } from "./types";

export const boardQuery = (projectId: string, sprintId?: string) =>
  queryOptions({
    queryKey: ["board", projectId, sprintId ?? "current"] as const,
    queryFn: () => apiRequest<Board>(`/engineering/projects/${projectId}/board${sprintId ? `?sprintId=${sprintId}` : ""}`),
    retry: false,
  });

export const planningQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["planning", projectId] as const,
    queryFn: () => apiRequest<Planning>(`/engineering/projects/${projectId}/planning`),
    retry: false,
  });

export const viewsQuery = (projectId: string, enabled = true) =>
  queryOptions({
    queryKey: ["views", projectId] as const,
    queryFn: () => apiRequest<SavedView[]>(`/engineering/projects/${projectId}/views`),
    enabled,
    staleTime: 60_000,
  });
