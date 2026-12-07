import { useQuery } from "@tanstack/react-query";
import { Empty, Panel } from "../components/ui";
import { apiRequest } from "../services/api/client";

interface AuditRow {
  id: string;
  action: string;
  resourceType: string;
  createdAt: string;
  actor: { firstName: string; lastName: string } | null;
}

export function AuditPage() {
  const audit = useQuery({
    queryKey: ["audit"],
    queryFn: () => apiRequest<AuditRow[]>("/audit?limit=50"),
  });

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-[28px] font-semibold">Audit</h1>
        <p className="mt-1 text-[14px] text-neutral">Administrative actions recorded by the platform.</p>
      </header>
      <Panel title="Recent actions">
        {audit.isPending ? <p className="text-[14px] text-neutral">Loading audit records</p> : null}
        {audit.data?.data.length === 0 ? <Empty>No audit records yet.</Empty> : null}
        <ul className="divide-y divide-line">
          {audit.data?.data.map((record) => (
            <li key={record.id} className="flex items-center justify-between gap-4 py-3 text-[14px]">
              <div>
                <p className="font-medium">{record.action}</p>
                <p className="text-[13px] text-neutral">
                  {record.actor ? `${record.actor.firstName} ${record.actor.lastName}` : "System"} · {record.resourceType}
                </p>
              </div>
              <time className="font-mono text-[12px] text-neutral">{new Date(record.createdAt).toLocaleString()}</time>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
