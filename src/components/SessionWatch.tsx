import { useEffect, useState, useSyncExternalStore } from "react";
import { apiRequest } from "../services/api/client";
import { useSession } from "../services/auth/session";
import { formatRemaining, getSessionExpiry, setSessionExpiry, subscribeSessionExpiry, WARNING_MS } from "../services/auth/sessionClock";
import { Modal } from "./Modal";
import { Button } from "./ui";

/**
 * Warns two minutes before the session ends, so unsaved work is not lost to a silent sign-out.
 * Staying signed in counts as activity. A session that reaches its absolute length cannot be
 * extended, so that warning only asks the person to save their work.
 */
export function SessionWatch() {
  const { profile, logout } = useSession();
  const expiresAt = useSyncExternalStore(subscribeSessionExpiry, getSessionExpiry);
  const [now, setNow] = useState(() => Date.now());
  const [extending, setExtending] = useState(false);

  useEffect(() => {
    if (expiresAt === null) return;
    const untilWarning = expiresAt - WARNING_MS - Date.now();
    const tick = () => setNow(Date.now());
    if (untilWarning > 0) {
      const timer = setTimeout(tick, untilWarning);
      return () => clearTimeout(timer);
    }
    tick();
    const timer = setInterval(tick, 1_000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  if (!profile || expiresAt === null) return null;
  const remaining = expiresAt - now;
  if (remaining <= 0 || remaining > WARNING_MS) return null;

  const absolute = profile.session ? Date.parse(profile.session.absoluteExpiresAt) : null;
  const final = absolute !== null && expiresAt >= absolute - 2_000;
  const minutes = Math.max(1, Math.ceil(remaining / 60_000));

  async function stay() {
    setExtending(true);
    try {
      const result = await apiRequest<{ expiresAt: string }>("/auth/session/extend", { method: "POST" });
      setSessionExpiry(result.data.expiresAt);
    } catch {
      // A failed request means the session already ended. The sign-in screen follows.
    } finally {
      setExtending(false);
    }
  }

  return (
    <Modal
      open
      size="sm"
      title={final ? "Your session is ending" : "Still there?"}
      onClose={final ? () => undefined : () => void stay()}
      dirty={false}
    >
      <div className="grid gap-4 text-[14px]">
        <p>
          {final
            ? "Your session reaches its maximum length and cannot be extended. Save your work, then sign in again."
            : "You will be signed out because there has been no activity."}
        </p>
        <p className="font-mono text-[28px] tracking-tight" aria-hidden="true">
          {formatRemaining(remaining)}
        </p>
        <p role="status" className="sr-only">
          You will be signed out in about {minutes} {minutes === 1 ? "minute" : "minutes"}.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => void logout()}>
            Sign out now
          </Button>
          {final ? null : (
            <Button type="button" loading={extending} onClick={() => void stay()}>
              Stay signed in
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
