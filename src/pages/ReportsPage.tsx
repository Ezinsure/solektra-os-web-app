import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Empty, Field, Panel, SelectField } from "../components/ui";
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
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold">Reports</h1>
          <p className="mt-1 text-[14px] text-neutral">Dates use Africa/Kigali. Open task counts are not performance scores.</p>
        </div>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget as HTMLFormElement);
            setFrom(String(form.get("from") ?? ""));
            setTo(String(form.get("to") ?? ""));
          }}
        >
          <Field label="From" name="from" type="date" defaultValue={from} />
          <Field label="To" name="to" type="date" defaultValue={to} />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
      </header>
      {error ? <p className="text-[13px] text-danger">{error}</p> : null}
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
        <table className="w-full text-left text-[14px]">
          <thead className="text-[12px] text-neutral">
            <tr>
              <th className="py-2">Department</th>
              <th>Active projects</th>
              <th>Health</th>
              <th>Overdue</th>
              <th>Blocked</th>
              <th>Completed</th>
            </tr>
          </thead>
          <tbody>
            {management.data?.data.departments.map((department) => (
              <tr key={department.departmentId} className="border-t border-line">
                <td className="py-2">{department.department}</td>
                <td>{department.activeProjects}</td>
                <td>{department.health}</td>
                <td>{department.overdue}</td>
                <td>{department.blocked}</td>
                <td>{department.completed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      {operational && engineering.data ? (
        <Panel
          title="Engineering"
          action={can(profile, "reports.export") ? <Button onClick={() => void download("engineering")}>Export</Button> : null}
        >
          <section className="mb-4 grid gap-4 md:grid-cols-4">
            <Stat label="Active projects" value={engineering.data.data.activeProjects} />
            <Stat label="Overdue" value={engineering.data.data.overdue} />
            <Stat label="Blocked" value={engineering.data.data.blocked} />
            <Stat label="Delivery reliability" value={engineering.data.data.deliveryReliability === null ? "—" : `${engineering.data.data.deliveryReliability}%`} />
          </section>
          <div className="mb-6 grid gap-2">
            {engineering.data.data.trends.length === 0 ? <Empty>No created or completed work in this period.</Empty> : null}
            {engineering.data.data.trends.map((point) => (
              <div key={point.period} className="grid grid-cols-[110px_1fr] items-center gap-3 text-[13px]">
                <span className="text-neutral">{point.period}</span>
                <div className="grid gap-1">
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${(point.completed / maxTrend) * 100}%` }} />
                  <div className="h-2 rounded-full bg-line" style={{ width: `${(point.created / maxTrend) * 100}%` }} />
                </div>
              </div>
            ))}
            <p className="text-[12px] text-neutral">Blue is completed work. Grey is created work. Weeks start on Monday in Africa/Kigali.</p>
          </div>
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
                  <form
                    className="flex flex-wrap items-end gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      recordHealth.mutate({ id: project.id, health: String(form.get("health")), note: String(form.get("note")) });
                    }}
                  >
                    <SelectField label="Manual health" name="health">
                      {["HEALTHY", "AT_RISK", "DELAYED", "ON_HOLD", "COMPLETED"].map((health) => (
                        <option key={health} value={health}>
                          {health}
                        </option>
                      ))}
                    </SelectField>
                    <Field label="Explanation" name="note" required />
                    <Button type="submit" variant="secondary">
                      Record
                    </Button>
                  </form>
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
          <ul className="mt-3 divide-y divide-line">
            {team.data?.data.members.map((member) => (
              <li key={member.userId} className="flex justify-between py-2 text-[14px]">
                <span>{member.name}</span>
                <span className="text-neutral">
                  {member.open} open · {member.blocked} blocked · {member.overdue} overdue
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <article>
      <p className="text-[12px] text-neutral">{label}</p>
      <p className="text-[22px] font-semibold">{value}</p>
    </article>
  );
}
