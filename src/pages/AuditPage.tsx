import { useQuery } from "@tanstack/react-query";
import { DataTable, PageHeader } from "../components/ui";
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
    queryFn: () => apiRequest<AuditRow[]>("/audit?limit=100"),
  });
  const rows = audit.data?.data ?? [];

  return (
    <div className="grid gap-6">
      <PageHeader title="Audit" description="Administrative actions recorded by the platform." />
      <DataTable
        rows={rows}
        loading={audit.isPending}
        empty="No audit records yet."
        rowKey={(record) => record.id}
        searchText={(record) => `${record.action} ${record.resourceType} ${record.actor?.firstName ?? ""} ${record.actor?.lastName ?? ""}`}
        filters={[{ label: "Resource", options: [...new Set(rows.map((record) => record.resourceType))], value: (record) => record.resourceType }]}
        columns={[
          { key: "action", header: "Action", sortable: true, sortValue: (record) => record.action, render: (record) => <span className="font-medium">{record.action}</span> },
          { key: "resource", header: "Resource", sortable: true, sortValue: (record) => record.resourceType, render: (record) => record.resourceType },
          {
            key: "actor",
            header: "Actor",
            sortable: true,
            sortValue: (record) => record.actor?.lastName ?? "",
            render: (record) => (record.actor ? `${record.actor.firstName} ${record.actor.lastName}` : "System"),
          },
          {
            key: "when",
            header: "When",
            sortable: true,
            sortValue: (record) => record.createdAt,
            render: (record) => <time className="font-mono text-[12px] text-neutral">{new Date(record.createdAt).toLocaleString()}</time>,
          },
        ]}
      />
    </div>
  );
}
