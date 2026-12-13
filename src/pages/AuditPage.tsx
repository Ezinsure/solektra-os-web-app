import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DataTable, Field, PageHeader, SelectField } from "../components/ui";
import { apiRequest } from "../services/api/client";

interface AuditRow {
  id: string;
  action: string;
  resourceType: string;
  createdAt: string;
  actor: { firstName: string; lastName: string } | null;
}

/** Areas of the audit log. Each is the start of the action names it covers. */
const AREAS: { label: string; prefix: string }[] = [
  { label: "All activity", prefix: "" },
  { label: "Sign-in and sessions", prefix: "auth." },
  { label: "People and access", prefix: "users." },
  { label: "Departments", prefix: "departments." },
  { label: "Teams", prefix: "teams." },
  { label: "Work and comments", prefix: "work." },
  { label: "Sprints", prefix: "sprint." },
  { label: "Projects", prefix: "projects." },
  { label: "Meetings", prefix: "meetings." },
  { label: "Meeting summaries", prefix: "summary." },
  { label: "Reports and insight", prefix: "reports." },
  { label: "Individual insight views", prefix: "insights." },
  { label: "Files", prefix: "files." },
];

/** A day as the start or end of that day in Africa/Kigali (UTC+2, no daylight saving). */
function dayBoundary(day: string, end: boolean) {
  return day ? `${day}T${end ? "23:59:59.999" : "00:00:00.000"}+02:00` : "";
}

export function AuditPage() {
  const [prefix, setPrefix] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const query = new URLSearchParams({ limit: "100" });
  if (prefix) query.set("action", prefix);
  if (from) query.set("from", dayBoundary(from, false));
  if (to) query.set("to", dayBoundary(to, true));

  const audit = useQuery({
    queryKey: ["audit", prefix, from, to],
    queryFn: () => apiRequest<AuditRow[]>(`/audit?${query.toString()}`),
  });
  const rows = audit.data?.data ?? [];
  const reversed = Boolean(from && to && from > to);

  return (
    <div className="grid gap-6">
      <PageHeader title="Audit" description="Administrative and security actions recorded by the platform. Times are in Kigali." />
      <form className="grid gap-4 border-b border-line pb-5 sm:grid-cols-3" onSubmit={(event) => event.preventDefault()} aria-label="Audit filters">
        <SelectField label="Area" value={prefix} onChange={(event) => setPrefix(event.target.value)}>
          {AREAS.map((area) => (
            <option key={area.label} value={area.prefix}>
              {area.label}
            </option>
          ))}
        </SelectField>
        <Field label="From" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
        <Field label="To" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} error={reversed ? "The end date is before the start date." : undefined} />
      </form>
      {audit.isError ? (
        <p role="alert" className="text-[13px] text-danger-ink">
          The audit log could not be loaded.
        </p>
      ) : null}
      <DataTable
        rows={reversed ? [] : rows}
        loading={audit.isPending}
        empty="No audit records match."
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
