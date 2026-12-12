import { queryOptions } from "@tanstack/react-query";
import type { Person, ProjectDetail, WorkDetail } from "../../lib/engineering";
import { apiRequest } from "../../services/api/client";

export const workDetailQuery = (workId: string) =>
  queryOptions({
    queryKey: ["work-item", workId] as const,
    queryFn: () => apiRequest<WorkDetail>(`/engineering/work/${workId}`),
    retry: false,
  });

export const projectQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["project", projectId] as const,
    queryFn: () => apiRequest<ProjectDetail>(`/engineering/projects/${projectId}`),
    retry: false,
  });

export const assignableQuery = (projectId: string, enabled: boolean) =>
  queryOptions({
    queryKey: ["project", projectId, "assignable"] as const,
    queryFn: () => apiRequest<Person[]>(`/engineering/projects/${projectId}/assignable`),
    enabled,
    staleTime: 60_000,
  });
