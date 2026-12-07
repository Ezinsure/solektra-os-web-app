import { FormEvent, useState } from "react";
import { Button, Field, Panel } from "../components/ui";
import { apiRequest, ApiError } from "../services/api/client";
import { useSession } from "../services/auth/session";

export function ProfilePage() {
  const { profile } = useSession();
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
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Password could not be changed.");
    }
  }

  if (!profile) {
    return null;
  }

  return (
    <div className="grid max-w-xl gap-6">
      <header>
        <h1 className="text-[28px] font-semibold">Profile</h1>
        <p className="mt-1 text-[14px] text-neutral">
          {profile.firstName} {profile.lastName} · {profile.timezone}
        </p>
      </header>
      <Panel title="Change password">
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="Current password" name="currentPassword" type="password" required />
          <Field label="New password" name="newPassword" type="password" required minLength={10} />
          {error ? <p className="text-[13px] text-danger">{error}</p> : null}
          {message ? <p className="text-[13px] text-teal">{message}</p> : null}
          <Button type="submit">Update password</Button>
        </form>
      </Panel>
    </div>
  );
}
