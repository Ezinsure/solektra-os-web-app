import { FormEvent, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, Field } from "../components/ui";
import { ApiError } from "../services/api/client";
import { useSession } from "../services/auth/session";

export function LoginPage() {
  const { profile, loading, login } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && profile) {
    return <Navigate to="/" replace />;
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
    <main className="flex min-h-screen items-center justify-center bg-cloud px-6">
      <form onSubmit={onSubmit} className="grid w-full max-w-md gap-5 rounded-[12px] border border-line bg-surface px-8 py-10">
        <div>
          <p className="text-[12px] font-medium tracking-wide text-neutral uppercase">Solektra Rwanda</p>
          <h1 className="mt-2 text-[28px] font-semibold">Sign in</h1>
          <p className="mt-1 text-[14px] text-neutral">One company. Connected work.</p>
        </div>
        <Field label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <Field label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        {error ? <p className="text-[13px] text-danger">{error}</p> : null}
        <Button type="submit" disabled={submitting || loading}>
          {submitting ? "Signing in" : "Sign in"}
        </Button>
      </form>
    </main>
  );
}
