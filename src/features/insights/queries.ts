import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { apiRequest } from "../../services/api/client";
import type { Definition, ManagementReport, PeopleReport, PersonInsight, Portfolio, ProjectOverview, TeamReport } from "./types";

export interface PeriodParams {
  from?: string;
  to?: string;
}

function search(params: { from?: string; to?: string; departmentId?: string; teamId?: string }): string {
  const entries = (Object.entries(params) as Array<[string, string | undefined]>).filter((entry): entry is [string, string] => Boolean(entry[1]));
  return entries.length === 0 ? "" : `?${new URLSearchParams(entries).toString()}`;
}

export const portfolioQuery = (period: PeriodParams, departmentId?: string) =>
  queryOptions({
    queryKey: ["insights", "portfolio", period.from ?? "", period.to ?? "", departmentId ?? ""],
    queryFn: () => apiRequest<Portfolio>(`/reporting/portfolio${search({ ...period, departmentId })}`),
    staleTime: 30_000,
  });

export const managementQuery = (period: PeriodParams, enabled = true) =>
  queryOptions({
    queryKey: ["insights", "management", period.from ?? "", period.to ?? ""],
    queryFn: () => apiRequest<ManagementReport>(`/reporting/management${search(period)}`),
    enabled,
    staleTime: 30_000,
  });

export const overviewQuery = (projectId: string, period: PeriodParams) =>
  queryOptions({
    queryKey: ["insights", "overview", projectId, period.from ?? "", period.to ?? ""],
    queryFn: () => apiRequest<ProjectOverview>(`/reporting/projects/${projectId}/overview${search(period)}`),
    staleTime: 30_000,
  });

export const teamQuery = (teamId: string, enabled = true) =>
  queryOptions({
    queryKey: ["insights", "team", teamId],
    queryFn: () => apiRequest<TeamReport>(`/reporting/teams/${teamId}`),
    enabled: enabled && Boolean(teamId),
    staleTime: 30_000,
  });

export const personQuery = (userId: string, period: PeriodParams, enabled = true) =>
  queryOptions({
    queryKey: ["insights", "person", userId, period.from ?? "", period.to ?? ""],
    queryFn: () => apiRequest<PersonInsight>(`/reporting/people/${userId}${search(period)}`),
    enabled: enabled && Boolean(userId),
    // Each load is written to the audit log, so keep the answer for a while instead of asking again on focus.
    staleTime: 5 * 60_000,
  });

export const peopleQuery = (period: PeriodParams, filters: { departmentId?: string; teamId?: string }, enabled = true) =>
  queryOptions({
    queryKey: ["insights", "people", period.from ?? "", period.to ?? "", filters.departmentId ?? "", filters.teamId ?? ""],
    queryFn: () => apiRequest<PeopleReport>(`/reporting/people${search({ ...period, ...filters })}`),
    enabled,
    // Every load is written to the audit log, so do not ask again on focus or for a few minutes.
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  });

export const definitionsQuery = (enabled = true) =>
  queryOptions({
    queryKey: ["insights", "definitions"],
    queryFn: () => apiRequest<Definition[]>("/reporting/definitions"),
    enabled,
    staleTime: 10 * 60_000,
  });
