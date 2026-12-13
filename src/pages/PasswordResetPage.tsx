import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { Button, Field, PasswordField } from "../components/ui";
import { ApiError, apiRequest } from "../services/api/client";
import { useSession } from "../services/auth/session";

/** The emailed link is /reset-password#token=... . A token in the query is accepted too, for older links. */
function tokenFromLocation(params: URLSearchParams): string {
  const fromHash = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
  return fromHash ?? params.get("token") ?? "";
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
    <AuthLayout title="Reset password" description="We will send reset instructions if this email belongs to an active account.">
      {notice ? (
        <div className="grid gap-4">
          <p className="text-[14px]">{notice}</p>
          <p className="text-[13px] text-neutral">Open the link in that email to choose a new password. The link works once and expires in 30 minutes. If nothing arrives within a few minutes, check your spam folder.</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="Email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          {error ? <p role="alert" className="border border-danger bg-danger-soft px-3 py-2 text-[13px] text-danger-ink">{error}</p> : null}
          <Button type="submit" loading={submitting} disabled={loading}>
            Send reset instructions
          </Button>
        </form>
      )}
      <Link to="/login" className="text-[13px] font-medium text-primary hover:underline">
        Back to sign in
      </Link>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const { profile, loading } = useSession();
  const [params] = useSearchParams();
  const [token, setToken] = useState(() => tokenFromLocation(params));
  // The link carries the token after a #. Once it is read, take it out of the address bar and the history.
  const linked = useRef(token !== "").current;
  useEffect(() => {
    if (window.location.hash || window.location.search.includes("token=")) window.history.replaceState(null, "", window.location.pathname);
  }, []);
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
    <AuthLayout title="Choose a new password" description="Use a password of at least 10 characters, with a letter and a number.">
      {notice ? (
        <p className="text-[14px]">{notice}</p>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4">
          {linked ? null : <Field label="Reset token" autoComplete="one-time-code" value={token} onChange={(event) => setToken(event.target.value)} required />}
          <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          <PasswordField label="Confirm password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
          {error ? <p role="alert" className="border border-danger bg-danger-soft px-3 py-2 text-[13px] text-danger-ink">{error}</p> : null}
          {error && linked ? (<Link to="/forgot-password" className="text-[13px] font-medium text-primary hover:underline">Request a new link</Link>) : null}
          <Button type="submit" loading={submitting} disabled={loading}>
            Update password
          </Button>
        </form>
      )}
      <Link to="/login" className="text-[13px] font-medium text-primary hover:underline">
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
