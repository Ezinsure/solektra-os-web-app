import { queryOptions } from "@tanstack/react-query";
import type { Person } from "../../lib/engineering";
import type { MeetingDetail, MeetingType } from "../../lib/meetings";
import { apiRequest } from "../../services/api/client";

export const meetingQuery = (id: string) =>
  queryOptions({
    queryKey: ["meeting", id] as const,
    queryFn: () => apiRequest<MeetingDetail>(`/meetings/${id}`),
    retry: false,
  });

export const meetingTypesQuery = () =>
  queryOptions({
    queryKey: ["meeting-types"] as const,
    queryFn: () => apiRequest<MeetingType[]>("/meetings/types"),
    staleTime: 5 * 60_000,
  });

export const meetingPeopleQuery = (departmentId: string) =>
  queryOptions({
    queryKey: ["meeting-people", departmentId] as const,
    queryFn: () => apiRequest<Person[]>(`/meetings/people?departmentId=${departmentId}`),
    enabled: Boolean(departmentId),
    staleTime: 60_000,
  });
