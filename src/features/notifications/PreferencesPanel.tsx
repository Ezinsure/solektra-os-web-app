import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../../components/toast";
import { Panel } from "../../components/ui";
import { ApiError, apiRequest } from "../../services/api/client";
import { can, useSession } from "../../services/auth/session";

interface Preferences {
  inApp: boolean;
  email: boolean;
}

const KEY = ["notification-preferences"] as const;

/** Where a person chooses how they hear about assignments, comments, blocked work, meetings, and tasks from their points. */
export function PreferencesPanel() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const preferences = useQuery({
    queryKey: KEY,
    enabled: can(profile, "notifications.view"),
    queryFn: () => apiRequest<Preferences>("/notifications/preferences"),
  });
  const save = useMutation({
    mutationFn: (body: Preferences) => apiRequest<Preferences>("/notifications/preferences", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: async () => {
      toast("Notification preferences saved.");
      await queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: (caught) => toast(caught instanceof ApiError ? caught.message : "Could not save your preferences.", "error"),
  });

  if (!profile || !can(profile, "notifications.view")) return null;
  const current = preferences.data?.data;

  function toggle(change: Partial<Preferences>) {
    if (!current) return;
    save.mutate({ ...current, ...change });
  }

  return (
    <Panel title="Notifications">
      <p className="mb-4 text-[13px] text-neutral">
        You are told when work is assigned to you, when someone comments on your work, when your work is blocked, when you are added to a meeting, and when a task is created from your meeting point.
      </p>
      {preferences.isPending ? <p className="text-[13px] text-neutral">Loading your preferences.</p> : null}
      {preferences.isError ? <p role="alert" className="text-[13px] text-danger-ink">Your preferences could not be loaded.</p> : null}
      {current ? (
        <div className="grid gap-3 text-[14px]">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1" checked={current.inApp} disabled={save.isPending} onChange={(event) => toggle({ inApp: event.target.checked })} />
            <span>
              <span className="block font-medium">In the app</span>
              <span className="block text-[13px] text-neutral">Show them in the bell at the top of the page.</span>
            </span>
          </label>
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1" checked={current.email} disabled={save.isPending} onChange={(event) => toggle({ email: event.target.checked })} />
            <span>
              <span className="block font-medium">By email</span>
              <span className="block text-[13px] text-neutral">Send each one to {profile.email} as well.</span>
            </span>
          </label>
        </div>
      ) : null}
    </Panel>
  );
}
