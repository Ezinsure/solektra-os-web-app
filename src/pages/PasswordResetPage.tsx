import { FormEvent, useState, type ReactNode } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { Logo } from "../components/Logo";
import { Button, Field, PasswordField } from "../components/ui";
import { ApiError, apiRequest } from "../services/api/client";
import { useSession } from "../services/auth/session";

function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-cloud px-4 py-10">
      <section className="grid w-full max-w-[420px] gap-5 rounded-panel border border-line bg-surface px-6 py-8 sm:px-8 sm:py-10">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <div>
            <p className="text-[15px] font-semibold tracking-[-0.02em]">Solektra OS</p>
            <p className="text-[12px] text-neutral">Solektra Rwanda</p>
          </div>
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[28px]">{title}</h1>
          <p className="mt-1 text-[14px] text-neutral">{description}</p>
        </div>
        {children}
      </section>
    </main>
  );
}

function messageFrom(caught: unknown) {
  if (!(caught instanceof ApiError)) return "Request failed.";
  const details = caught.errors ? Object.values(caught.errors).flat() : [];
  return details[0] ?? caught.message;
}

export function ForgotPasswordPage() {
  const { profile, loading } = useSession();
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && profile) return <Navigate to="/" replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/auth/password-reset", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setNotice(result.message);
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Reset password" description="We will send reset instructions if this email belongs to an active account.">
      {notice ? (
        <div className="grid gap-4">
          <p className="text-[14px]">{notice}</p>
          <p className="text-[13px] text-neutral">Use the reset token from that message to choose a new password. The token expires in 30 minutes.</p>
          <Link to="/reset-password" className="text-[13px] font-medium text-primary">
            Enter reset token
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="Email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
          <Button type="submit" disabled={submitting || loading}>
            {submitting ? "Sending" : "Send reset instructions"}
          </Button>
        </form>
      )}
      <Link to="/login" className="text-[13px] font-medium text-primary">
        Back to sign in
      </Link>
    </AuthCard>
  );
}

export function ResetPasswordPage() {
  const { profile, loading } = useSession();
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && profile) return <Navigate to="/" replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiRequest("/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token, newPassword: password }),
      });
      setNotice(result.message);
    } catch (caught) {
      setError(messageFrom(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title="Choose a new password" description="Use the reset token and a password of at least 10 characters, with a letter and a number.">
      {notice ? (
        <p className="text-[14px]">{notice}</p>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="Reset token" autoComplete="one-time-code" value={token} onChange={(event) => setToken(event.target.value)} required />
          <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <PasswordField label="Confirm password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
          {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
          <Button type="submit" disabled={submitting || loading}>
            {submitting ? "Saving" : "Update password"}
          </Button>
        </form>
      )}
      <Link to="/login" className="text-[13px] font-medium text-primary">
        Back to sign in
      </Link>
    </AuthCard>
  );
}
