import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
import { Button, PasswordField, Field } from "../components/ui";
import { ApiError } from "../services/api/client";
import { useSession } from "../services/auth/session";

/** Only paths inside the application are accepted as a return location. */
function safeReturnPath(state: unknown) {
  const from = typeof state === "object" && state !== null && "from" in state ? (state as { from: unknown }).from : null;
  return typeof from === "string" && from.startsWith("/") && !from.startsWith("//") && !from.startsWith("/login") ? from : "/";
}

export function LoginPage() {
  const { profile, loading, login } = useSession();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && profile) {
    return <Navigate to={safeReturnPath(location.state)} replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await login(email, password);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Sign-in failed. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Sign in" description="One company. Connected work.">
      <form onSubmit={onSubmit} className="grid gap-5">
        <Field label="Email" type="email" autoComplete="username" autoFocus value={email} onChange={(event) => setEmail(event.target.value)} required />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          labelAction={
            <Link to="/forgot-password" className="text-[13px] font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          }
        />
        {error ? (
          <p role="alert" className="border border-danger bg-danger-soft px-3 py-2 text-[13px] text-danger-ink">
            {error}
          </p>
        ) : null}
        <Button type="submit" loading={submitting} loadingLabel="Signing in" disabled={loading}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
