import { FormEvent, useState } from "react";
import { toast } from "../components/toast";
import { SessionsPanel } from "../features/auth/SessionsPanel";
import { PreferencesPanel } from "../features/notifications/PreferencesPanel";
import { Badge, Button, Modal, PageHeader, Panel, PasswordField } from "../components/ui";
import { apiRequest, ApiError } from "../services/api/client";
import { useSession } from "../services/auth/session";

export function ProfilePage() {
  const { profile } = useSession();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    setMessage("");
    try {
      const result = await apiRequest("/auth/password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: String(form.get("currentPassword")),
          newPassword: String(form.get("newPassword")),
        }),
      });
      setMessage(result.message);
      toast(result.message);
      setOpen(false);
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : "Password could not be changed.";
      setError(message);
      toast(message, "error");
    }
  }

  if (!profile) return null;

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader
        title="Profile"
        description={`${profile.firstName} ${profile.lastName} · ${profile.timezone}`}
        action={
          <Button type="button" onClick={() => setOpen(true)}>
            Change password
          </Button>
        }
      />
      <Panel title="Account">
        <dl className="grid gap-4 text-[14px] sm:grid-cols-2">
          <div>
            <dt className="text-[12px] text-neutral">Email</dt>
            <dd className="mt-1 font-medium">{profile.email}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-neutral">Roles</dt>
            <dd className="mt-1 flex flex-wrap gap-2">
              {profile.roles.map((role) => (
                <Badge key={`${role.key}-${role.departmentId}`} tone="primary">
                  {role.name}
                </Badge>
              ))}
            </dd>
          </div>
        </dl>
        {message ? <p role="status" className="mt-4 text-[13px] text-teal-ink">{message}</p> : null}
      </Panel>
      <PreferencesPanel />
      <SessionsPanel />
      <Modal open={open} title="Change password" onClose={() => setOpen(false)}>
        <form onSubmit={onSubmit} className="grid gap-4">
          <PasswordField label="Current password" name="currentPassword" required autoComplete="current-password" />
          <PasswordField label="New password" name="newPassword" required minLength={10} autoComplete="new-password" />
          {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Update password</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
