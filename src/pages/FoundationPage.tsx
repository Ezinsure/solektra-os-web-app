import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../services/api/client";

interface HealthData {
  status: "ok" | "degraded";
  database: "up" | "down";
  timezone: string;
  organization: string;
  time: string;
}

export function FoundationPage() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => apiRequest<HealthData>("/health"),
  });

  const database = health.data?.data.database;

  return (
    <main className="flex min-h-screen items-center justify-center bg-cloud px-6 py-16 text-ink">
      <section className="w-full max-w-xl rounded-[12px] border border-line bg-surface px-8 py-10">
        <p className="text-[12px] font-medium tracking-wide text-neutral uppercase">Solektra Rwanda</p>
        <h1 className="mt-3 text-[28px] font-semibold tracking-tight">Solektra OS</h1>
        <p className="mt-2 text-[14px] text-neutral">One company. Connected work.</p>
        <dl className="mt-8 grid gap-4 border-t border-line pt-6 text-[14px]">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-neutral">API</dt>
            <dd className="font-medium">{health.isPending ? "Checking" : health.isError ? "Unavailable" : "Connected"}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-neutral">Database</dt>
            <dd className="font-medium">{database === "up" ? "Ready" : health.isPending ? "Checking" : "Unavailable"}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-neutral">Timezone</dt>
            <dd className="font-mono text-[13px]">{health.data?.data.timezone ?? "Africa/Kigali"}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
