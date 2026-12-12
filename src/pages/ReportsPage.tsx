import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, DataTable, Empty, Field, Modal, PageHeader, Panel, SelectField, statusTone } from "../components/ui";
import { apiRequest, ApiError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface Definition {
  name: string;
  purpose: string;
  calculation: string;
  limitations: string;
}

interface EngineeringReport {
  period: { from: string; to: string; timezone: string };
  activeProjects: number;
  overdue: number;
  blocked: number;
  completed: number;
  deliveryReliability: number | null;
  trends: { period: string; created: number; completed: number }[];
  projects: {
    id: string;
    name: string;
    status: string;
    health: string;
    automatic: string;
    progress: number | null;
    factors: string[];
    overdueCount: number;
    owner: string;
    targetDate: string | null;
  }[];
  overdueItems: { id: string; reference: string; title: string }[];
}

interface ManagementReport {
  disclaimer: string;
  departments: { departmentId: string; department: string; activeProjects: number; health: string; overdue: number; blocked: number; completed: number }[];
}

interface TeamReport {
  disclaimer: string;
  team: { name: string; department: string };
  members: { userId: string; name: string; open: number; blocked: number; overdue: number }[];
}

interface Team {
  id: string;
  name: string;
}

export function ReportsPage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [teamId, setTeamId] = useState("");
  const [error, setError] = useState("");
  const [healthProject, setHealthProject] = useState<{ id: string; name: string } | null>(null);
  const query = `${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`.replace(/^&/, "?");
  const operational = can(profile, "tasks.view");
  const definitions = useQuery({
    queryKey: ["metric-definitions"],
    queryFn: () => apiRequest<Definition[]>("/reporting/definitions"),
  });
  const engineering = useQuery({
    queryKey: ["engineering-report", from, to],
    enabled: operational,
    queryFn: () => apiRequest<EngineeringReport>(`/reporting/engineering${query}`),
  });
  const management = useQuery({
    queryKey: ["management-report", from, to],
    queryFn: () => apiRequest<ManagementReport>(`/reporting/management${query}`),
  });
  const teams = useQuery({
    queryKey: ["teams"],
    enabled: operational,
    queryFn: () => apiRequest<Team[]>("/teams"),
  });
  const team = useQuery({
    queryKey: ["team-report", teamId],
    enabled: operational && Boolean(teamId),
    queryFn: () => apiRequest<TeamReport>(`/reporting/teams/${teamId}`),
  });
  const recordHealth = useMutation({
    mutationFn: (input: { id: string; health: string; note: string }) =>
      apiRequest(`/reporting/projects/${input.id}/health`, {
        method: "PATCH",
        body: JSON.stringify({ health: input.health, note: input.note }),
      }),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["engineering-report"] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not record project health."),
  });

  async function download(kind: "engineering" | "management") {
    const exported = await apiRequest<{ filename: string; csv: string }>(`/reporting/export?kind=${kind}${query.replace("?", "&")}`);
    const blob = new Blob([exported.data.csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = exported.data.filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  const maxTrend = Math.max(1, ...(engineering.data?.data.trends.flatMap((point) => [point.created, point.completed]) ?? [1]));

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Reports"
        description="Dates use Africa/Kigali. Open task counts are not performance scores."
        action={
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              setFrom(String(form.get("from") ?? ""));
              setTo(String(form.get("to") ?? ""));
            }}
          >
            <Field label="From" name="from" type="date" defaultValue={from} />
            <Field label="To" name="to" type="date" defaultValue={to} />
            <Button type="submit" variant="secondary">Apply</Button>
          </form>
        }
      />
      {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
      <Panel title="Metric definitions">
        <ul className="grid gap-3">
          {definitions.data?.data.map((metric) => (
            <li key={metric.name} className="text-[14px]">
              <p className="font-medium">{metric.name}</p>
              <p className="text-[13px] text-neutral">{metric.calculation}</p>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Department summary" action={can(profile, "reports.export") ? <Button onClick={() => void download("management")}>Export</Button> : null}>
        <p className="mb-3 text-[13px] text-neutral">{management.data?.data.disclaimer}</p>
        <DataTable
          rows={management.data?.data.departments ?? []}
          rowKey={(department) => department.departmentId}
          searchText={(department) => `${department.department} ${department.health}`}
          columns={[
            { key: "department", header: "Department", sortable: true, sortValue: (department) => department.department, render: (department) => <span className="font-medium">{department.department}</span> },
            { key: "active", header: "Active projects", sortable: true, sortValue: (department) => department.activeProjects, render: (department) => department.activeProjects },
            { key: "health", header: "Health", sortable: true, sortValue: (department) => department.health, render: (department) => <Badge tone={statusTone(department.health)}>{department.health}</Badge> },
            { key: "overdue", header: "Overdue", sortable: true, sortValue: (department) => department.overdue, render: (department) => department.overdue },
            { key: "blocked", header: "Blocked", sortable: true, sortValue: (department) => department.blocked, render: (department) => department.blocked },
            { key: "completed", header: "Completed", sortable: true, sortValue: (department) => department.completed, render: (department) => department.completed },
          ]}
        />
      </Panel>
      {operational && engineering.data ? (
        <Panel
          title="Engineering"
          action={can(profile, "reports.export") ? <Button onClick={() => void download("engineering")}>Export</Button> : null}
        >
          <section className="mb-4 grid grid-cols-2 divide-x divide-y divide-line overflow-hidden border border-line lg:grid-cols-4 lg:divide-y-0">
            <Stat label="Active projects" value={engineering.data.data.activeProjects} />
            <Stat label="Overdue" value={engineering.data.data.overdue} />
            <Stat label="Blocked" value={engineering.data.data.blocked} />
            <Stat label="Delivery reliability" value={engineering.data.data.deliveryReliability === null ? "—" : `${engineering.data.data.deliveryReliability}%`} />
          </section>
          <div className="mb-6 flex h-48 items-end gap-3 overflow-x-auto">
            {engineering.data.data.trends.length === 0 ? <Empty>No created or completed work in this period.</Empty> : null}
            {engineering.data.data.trends.map((point) => (
              <div key={point.period} className="flex min-w-10 flex-1 flex-col items-center gap-2">
                <div className="flex h-36 w-full items-end justify-center gap-1">
                  <div className="w-3 bg-primary/25" style={{ height: `${Math.max(4, (point.created / maxTrend) * 100)}%` }} />
                  <div className="w-3 bg-primary" style={{ height: `${Math.max(point.completed === 0 ? 0 : 4, (point.completed / maxTrend) * 100)}%` }} />
                </div>
                <span className="text-[11px] text-neutral">{point.period.slice(5)}</span>
              </div>
            ))}
          </div>
          <p className="mb-4 text-[12px] text-neutral">Blue is completed work. Pale blue is created work. Weeks start on Monday in Africa/Kigali.</p>
          <ul className="divide-y divide-line">
            {engineering.data.data.projects.map((project) => (
              <li key={project.id} className="grid gap-2 py-3 text-[14px]">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{project.name}</p>
                  <p className="text-[13px] text-neutral">
                    {project.health} · {project.progress === null ? "No estimated work" : `${project.progress}% by complexity`} · {project.owner}
                  </p>
                </div>
                <ul className="text-[13px] text-neutral">
                  {project.factors.map((factor) => (
                    <li key={factor}>{factor}</li>
                  ))}
                </ul>
                {can(profile, "projects.update") ? (
                  <Button type="button" variant="secondary" onClick={() => setHealthProject({ id: project.id, name: project.name })}>
                    Record health
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          <h3 className="mt-4 text-[14px] font-medium">Overdue work</h3>
          {engineering.data.data.overdueItems.length === 0 ? <Empty>No overdue work.</Empty> : null}
          <ul>
            {engineering.data.data.overdueItems.map((item) => (
              <li key={item.id} className="text-[14px]">
                {item.reference} {item.title}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {operational ? (
        <Panel title="Team workload">
          <SelectField label="Team" value={teamId} onChange={(event) => setTeamId(event.target.value)}>
            <option value="">Select a team</option>
            {teams.data?.data.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
          {team.data ? <p className="mt-3 text-[13px] text-neutral">{team.data.data.disclaimer}</p> : null}
          <div className="mt-3">
            <DataTable
              rows={team.data?.data.members ?? []}
              rowKey={(member) => member.userId}
              searchText={(member) => member.name}
              empty="Select a team to see workload."
              columns={[
                { key: "name", header: "Person", sortable: true, sortValue: (member) => member.name, render: (member) => member.name },
                { key: "open", header: "Open", sortable: true, sortValue: (member) => member.open, render: (member) => member.open },
                { key: "blocked", header: "Blocked", sortable: true, sortValue: (member) => member.blocked, render: (member) => member.blocked },
                { key: "overdue", header: "Overdue", sortable: true, sortValue: (member) => member.overdue, render: (member) => member.overdue },
              ]}
            />
          </div>
        </Panel>
      ) : null}
      <Modal error={error} open={Boolean(healthProject)} title={healthProject ? `Health for ${healthProject.name}` : "Project health"} onClose={() => setHealthProject(null)}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!healthProject) return;
            const form = new FormData(event.currentTarget);
            recordHealth.mutate({ id: healthProject.id, health: String(form.get("health")), note: String(form.get("note")) });
            setHealthProject(null);
          }}
        >
          <SelectField label="Manual health" name="health">
            {["HEALTHY", "AT_RISK", "DELAYED", "ON_HOLD", "COMPLETED"].map((health) => (
              <option key={health} value={health}>{health}</option>
            ))}
          </SelectField>
          <Field label="Explanation" name="note" required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setHealthProject(null)}>Cancel</Button>
            <Button type="submit">Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <article className="bg-surface px-4 py-3">
      <p className="text-[12px] text-neutral">{label}</p>
      <p className="text-[22px] font-semibold tracking-[-0.03em] tabular-nums">{value}</p>
    </article>
  );
}
