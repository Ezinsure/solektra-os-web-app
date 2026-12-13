import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../../components/toast";
import { Badge, Button, Panel } from "../../components/ui";
import { formatDateTime, timeAgo } from "../../lib/format";
import { ApiError, apiRequest } from "../../services/api/client";
import { useSession } from "../../services/auth/session";

interface SessionRow {
  id: string;
  current: boolean;
  device: string;
  ip: string | null;
  signedInAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

const KEY = ["sessions"] as const;

/** The signed-in user's own sessions, with the means to end any of them. */
export function SessionsPanel() {
  const queryClient = useQueryClient();
  const { logout } = useSession();
  const sessions = useQuery({ queryKey: KEY, queryFn: () => apiRequest<SessionRow[]>("/auth/sessions"), staleTime: 0 });
  const rows = sessions.data?.data ?? [];
  const others = rows.filter((row) => !row.current);

  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  const fail = (error: unknown) => toast(error instanceof ApiError ? error.message : "That did not work. Try again.", "error");

  const end = useMutation({
    mutationFn: (id: string) => apiRequest(`/auth/sessions/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      toast("Session ended.");
      await refresh();
    },
    onError: fail,
  });
  const endOthers = useMutation({
    mutationFn: () => apiRequest("/auth/sessions/end-others", { method: "POST" }),
    onSuccess: async (result) => {
      toast(result.message);
      await refresh();
    },
    onError: fail,
  });
  const everywhere = useMutation({
    mutationFn: () => apiRequest("/auth/logout-all", { method: "POST" }),
    onSuccess: () => void logout().catch(() => undefined),
    onError: fail,
  });

  return (
    <Panel
      title="Where you are signed in"
      action={
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={others.length === 0} loading={endOthers.isPending} onClick={() => endOthers.mutate()}>
            Sign out other devices
          </Button>
          <Button type="button" variant="secondary" loading={everywhere.isPending} onClick={() => everywhere.mutate()}>
            Sign out everywhere
          </Button>
        </div>
      }
    >
      {sessions.isPending ? <p className="text-[13px] text-neutral">Loading sessions.</p> : null}
      {sessions.isError ? (
        <p role="alert" className="text-[13px] text-danger-ink">
          Sessions could not be loaded.
        </p>
      ) : null}
      <ul className="grid">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-line py-3 not-first:border-t">
            <div className="min-w-0 text-[13px]">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {row.device}
                {row.current ? <Badge tone="teal">This device</Badge> : null}
              </p>
              <p className="mt-0.5 text-neutral">
                {row.ip ? `${row.ip} · ` : ""}
                signed in {formatDateTime(row.signedInAt)} · last active {timeAgo(row.lastActiveAt)}
              </p>
            </div>
            {row.current ? null : (
              <Button type="button" variant="secondary" aria-label={`End session on ${row.device}`} loading={end.isPending && end.variables === row.id} onClick={() => end.mutate(row.id)}>
                End session
              </Button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] text-neutral">A session also ends after a period of inactivity, and after a fixed time from sign-in.</p>
    </Panel>
  );
}
