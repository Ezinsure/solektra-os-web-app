import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Logo } from "../components/Logo";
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
      setError(caught instanceof ApiError ? caught.message : "Sign-in failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-cloud px-4 py-10">
      <form onSubmit={onSubmit} className="grid w-full max-w-[420px] gap-5 rounded-panel border border-line bg-surface px-6 py-8 sm:px-8 sm:py-10">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <div>
            <p className="text-[15px] font-semibold tracking-[-0.02em]">Solektra OS</p>
            <p className="text-[12px] text-neutral">Solektra Rwanda</p>
          </div>
        </div>
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em]">Sign in</h1>
          <p className="mt-1 text-[14px] text-neutral">One company. Connected work.</p>
        </div>
        <Field label="Email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <PasswordField label="Password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        <Link to="/forgot-password" className="justify-self-start text-[13px] font-medium text-primary">
          Forgot password?
        </Link>
        {error ? (
          <p role="alert" className="text-[13px] text-danger-ink">
            {error}
          </p>
        ) : null}
        <Button type="submit" loading={submitting} loadingLabel="Signing in" disabled={loading}>
          Sign in
        </Button>
      </form>
    </main>
  );
}
