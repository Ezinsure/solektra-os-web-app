import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CategoryChart, ChartFrame } from "../../components/charts/Charts";
import { DataTable } from "../../components/DataTable";
import { Progress } from "../../components/Progress";
import { Badge, Button, statusTone } from "../../components/ui";
import { labelize } from "../../lib/engineering";
import { formatDate } from "../../lib/format";
import { formatDay, percent } from "./format";
import { portfolioQuery, type PeriodParams } from "./queries";
import { StatStrip } from "./StatStrip";
import type { ProjectSummary } from "./types";

/** Every project the person may see, with the ones that need attention first. Counts come from the database. */
export function Portfolio({ period, departmentId, canRecordHealth, onRecordHealth }: { period: PeriodParams; departmentId?: string; canRecordHealth: boolean; onRecordHealth: (project: ProjectSummary) => void }) {
  const query = useQuery(portfolioQuery(period, departmentId));
  const data = query.data?.data;
  const totals = data?.totals;
  const statusHint = totals ? Object.entries(totals.byStatus).map(([status, count]) => `${count} ${labelize(status).toLowerCase()}`).join(", ") : undefined;
  const nothing = data && data.attention.projects.length === 0 && data.attention.blockedTickets.length === 0 && data.attention.overdueTickets.length === 0 && data.attention.unassignedUrgent === 0;
  const quiet = data ? data.trend.every((week) => week.created === 0 && week.resolved === 0) : false;

  if (query.isError) {
    return (
      <p role="alert" className="py-6 text-[14px] text-danger-ink">
        The portfolio could not be loaded. Check your connection and try again.
      </p>
    );
  }

  return (
    <div className="grid gap-5">
      <StatStrip
        loading={query.isPending}
        items={[
          { label: "Projects", value: totals?.projects, hint: statusHint },
          { label: "Open tickets", value: totals?.openTickets },
          { label: "Closed tickets", value: totals?.closedTickets },
          { label: "Overdue", value: totals?.overdue },
          { label: "Blocked", value: totals?.blocked },
          { label: "Delivered on time", value: totals ? percent(totals.deliveryReliability) : undefined, hint: totals ? `of ${totals.reliabilityBasis} dated tickets finished in the period` : undefined },
        ]}
      />

      <section aria-label="Needs attention" className="grid gap-3 border border-line bg-surface p-4">
        <h3 className="text-[14px] font-semibold">Needs attention</h3>
        {query.isPending ? <p className="text-[13px] text-neutral">Loading</p> : null}
        {nothing ? <p className="py-3 text-[13px] text-neutral">Nothing needs attention right now.</p> : null}
        {data && !nothing ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="grid content-start gap-2">
              <h4 className="text-[13px] font-medium">Projects</h4>
              {data.attention.projects.length === 0 ? <p className="text-[13px] text-neutral">No project is delayed or at risk.</p> : null}
              <ul className="divide-y divide-line">
                {data.attention.projects.map((project) => (
                  <li key={project.id} className="grid gap-0.5 py-2 text-[13px]">
                    <span className="flex items-center gap-2">
                      <Link to={`/engineering/${project.id}?view=overview`} className="font-medium text-primary hover:underline">
                        {project.name}
                      </Link>
                      <Badge tone={statusTone(project.health)}>{labelize(project.health)}</Badge>
                    </span>
                    <span className="text-neutral">{project.reasons.join(". ")}</span>
                  </li>
                ))}
              </ul>
              {data.attention.unassignedUrgent > 0 ? <p className="text-[13px]">{data.attention.unassignedUrgent} critical or high-priority {data.attention.unassignedUrgent === 1 ? "ticket has" : "tickets have"} no assignee.</p> : null}
            </div>
            <div className="grid content-start gap-2">
              <h4 className="text-[13px] font-medium">Longest blocked{data.attention.blockedOverWeek > 0 ? ` (${data.attention.blockedOverWeek} blocked for over a week)` : ""}</h4>
              {data.attention.blockedTickets.length === 0 ? <p className="text-[13px] text-neutral">Nothing is blocked.</p> : null}
              <ul className="divide-y divide-line">
                {data.attention.blockedTickets.map((ticket) => (
                  <li key={ticket.id} className="flex items-baseline gap-3 py-2 text-[13px]">
                    <span className="w-20 shrink-0 font-mono text-[12px] text-neutral">{ticket.reference}</span>
                    <Link to={`/engineering/${ticket.projectId}?ticket=${ticket.id}`} className="min-w-0 flex-1 truncate text-primary hover:underline">
                      {ticket.title}
                    </Link>
                    <span className="shrink-0 text-[12px] text-neutral">{ticket.days === null ? "" : `${ticket.days} ${ticket.days === 1 ? "day" : "days"}`}</span>
                  </li>
                ))}
              </ul>
              <h4 className="mt-2 text-[13px] font-medium">Longest overdue</h4>
              {data.attention.overdueTickets.length === 0 ? <p className="text-[13px] text-neutral">Nothing is overdue.</p> : null}
              <ul className="divide-y divide-line">
                {data.attention.overdueTickets.map((ticket) => (
                  <li key={ticket.id} className="flex items-baseline gap-3 py-2 text-[13px]">
                    <span className="w-20 shrink-0 font-mono text-[12px] text-neutral">{ticket.reference}</span>
                    <Link to={`/engineering/${ticket.projectId}?ticket=${ticket.id}`} className="min-w-0 flex-1 truncate text-primary hover:underline">
                      {ticket.title}
                    </Link>
                    <span className="shrink-0 text-[12px] text-neutral">{formatDate(ticket.dueDate)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </section>

      <ChartFrame
        title="Open and closed work over time"
        description="Tickets created and tickets finished each week across these projects."
        loading={query.isPending}
        empty={quiet ? "No tickets were created or finished in this period." : null}
        series={[
          { id: "created", label: "Created", color: "var(--t-primary)" },
          { id: "resolved", label: "Resolved", color: "var(--t-teal)" },
        ]}
      >
        {data ? (
          <CategoryChart
            title="Created versus resolved by week, all projects"
            rows={data.trend.map((week) => ({ x: week.period, created: week.created, resolved: week.resolved }))}
            series={[
              { id: "created", label: "Created", color: "var(--t-primary)" },
              { id: "resolved", label: "Resolved", color: "var(--t-teal)" },
            ]}
            bars
            xLabel="Week starting Monday"
            yLabel="Tickets"
            formatX={formatDay}
          />
        ) : null}
      </ChartFrame>

      <section aria-label="Projects" className="grid gap-3">
        <h3 className="text-[14px] font-semibold">Projects</h3>
        <DataTable
          rows={data?.projects ?? []}
          loading={query.isPending}
          rowKey={(project) => project.id}
          searchText={(project) => `${project.name} ${project.key} ${project.owner} ${project.department}`}
          empty="No projects yet."
          caption="Projects, with the ones that need attention first"
          columns={[
            {
              key: "name",
              header: "Project",
              sortable: true,
              sortValue: (project) => project.name,
              render: (project) => (
                <span className="grid">
                  <Link to={`/engineering/${project.id}?view=overview`} className="font-medium text-primary hover:underline">
                    {project.name}
                  </Link>
                  <span className="text-[12px] text-neutral">
                    {project.key} · {project.department} · {project.owner}
                  </span>
                </span>
              ),
            },
            { key: "health", header: "Health", sortable: true, sortValue: (project) => project.health, render: (project) => <Badge tone={statusTone(project.health)}>{labelize(project.health)}</Badge> },
            {
              key: "progress",
              header: "Progress",
              sortable: true,
              sortValue: (project) => project.progress ?? -1,
              render: (project) => (project.progress === null ? <span className="text-neutral">Not estimated</span> : <span className="grid w-32 gap-1"><Progress value={project.progress} label={`Progress of ${project.name}`} /><span className="tabular text-[12px] text-neutral">{project.progress}%</span></span>),
            },
            { key: "open", header: "Open", sortable: true, sortValue: (project) => project.open, render: (project) => <span className="tabular">{project.open}</span> },
            { key: "done", header: "Closed", sortable: true, sortValue: (project) => project.done, render: (project) => <span className="tabular">{project.done}</span> },
            { key: "overdue", header: "Overdue", sortable: true, sortValue: (project) => project.overdue, render: (project) => <span className="tabular">{project.overdue}</span> },
            { key: "blocked", header: "Blocked", sortable: true, sortValue: (project) => project.blocked, render: (project) => <span className="tabular">{project.blocked}</span> },
            { key: "target", header: "Target", sortable: true, sortValue: (project) => project.targetDate ?? "9999", render: (project) => (project.targetDate ? formatDate(project.targetDate) : "—") },
            ...(canRecordHealth
              ? [
                  {
                    key: "actions",
                    header: "Assessment",
                    render: (project: ProjectSummary) => (
                      <Button type="button" variant="ghost" aria-label={`Record health for ${project.name}`} onClick={() => onRecordHealth(project)}>
                        Record health
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </section>
    </div>
  );
}
