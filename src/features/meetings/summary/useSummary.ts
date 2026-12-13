import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { apiRequest, BACKGROUND } from "../../../services/api/client";
import type { Summary } from "./types";

const ACTIVE_MS = 3_000;
const IDLE_MS = 15_000;
const IDLE_AFTER_MS = 60_000;

/**
 * The summary, kept fresh without a socket. A tiny version request runs about every three seconds
 * while the person is active, slows to fifteen when idle, and pauses in a hidden tab. A newer
 * version triggers one full read, which the server answers with 304 when nothing changed.
 */
export function useSummary(meetingId: string) {
  const queryClient = useQueryClient();
  const lastActive = useRef(Date.now());

  useEffect(() => {
    const mark = () => {
      lastActive.current = Date.now();
    };
    window.addEventListener("pointermove", mark);
    window.addEventListener("keydown", mark);
    return () => {
      window.removeEventListener("pointermove", mark);
      window.removeEventListener("keydown", mark);
    };
  }, []);

  const summary = useQuery({
    queryKey: ["summary", meetingId],
    queryFn: () => apiRequest<Summary>(`/meetings/${meetingId}/summary`),
  });
  const loaded = summary.data?.data.version;

  const latest = useQuery({
    queryKey: ["summary-version", meetingId],
    queryFn: () => apiRequest<{ version: number }>(`/meetings/${meetingId}/summary/version`, { headers: BACKGROUND }),
    enabled: loaded !== undefined,
    refetchInterval: () => (Date.now() - lastActive.current > IDLE_AFTER_MS ? IDLE_MS : ACTIVE_MS),
    refetchIntervalInBackground: false,
    staleTime: 0,
  });
  const newest = latest.data?.data.version;

  useEffect(() => {
    if (loaded !== undefined && newest !== undefined && newest > loaded) {
      void queryClient.invalidateQueries({ queryKey: ["summary", meetingId] });
    }
  }, [loaded, newest, meetingId, queryClient]);

  return summary;
}
