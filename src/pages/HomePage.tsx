import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DistributionBar } from "../components/charts/Charts";
import { Tabs } from "../components/Tabs";
import { PageHeader } from "../components/ui";
import { STATUS_COLORS } from "../features/insights/format";
import { PortfolioPanel } from "../features/insights/PortfolioPanel";
import { teamQuery } from "../features/insights/queries";
import { labelize } from "../lib/engineering";
import { apiRequest } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface PersonalReport {
  assigned: { id: string; reference: string; title: string; status: string; project: string }[];
  overdue: { id: string; reference: string; title: string; dueDate: string }[];
  upcoming: { id: string; reference: string; title: string; dueDate: string }[];
  blocked: { id: string; reference: string; title: string }[];
  recentActivity: { id: string; message: string; actor: string; createdAt: string }[];
}

/**
 * Overview. People who may see reports (administrators, department administrators) get a second view
 * with every project in their scope, and it opens first. Everyone else sees their own work.
 */
export function HomePage() {
  const { profile } = useSession();
  const [tab, setTab] = useState<string | null>(null);
  if (!profile) return null;
  if (!can(profile, "reports.view")) return <MyWork />;
  const active = tab ?? "projects";
  return (
    <div className="grid gap-6">
      <PageHeader title="Overview" description="Every project you oversee, and your own work." />
      <Tabs
        label="Overview views"
        tabs={[
          { id: "projects", label: "All projects" },
          { id: "mine", label: "My work" },
        ]}
        active={active}
        onChange={setTab}
      >
        {active === "projects" ? <PortfolioPanel /> : <MyWork embedded />}
      </Tabs>
    </div>
  );
}

function MyWork({ embedded = false }: { embedded?: boolean }) {
  const { profile } = useSession();
  const report = useQuery({
    queryKey: ["personal-report"],
    enabled: can(profile, "tasks.view"),
    queryFn: () => apiRequest<PersonalReport>("/reporting/personal"),
  });
  if (!profile) return null;
  const data = report.data?.data;
  const counts = new Map<string, number>();
  for (const item of data?.assigned ?? []) counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  const bars = [...counts.entries()];
  const teamRole = profile.roles.find((role) => role.key === "team_lead");
  const teamId = teamRole ? (teamRole.teamId ?? profile.teams[0]?.id ?? "") : "";
  const canViewTasks = can(profile, "tasks.view");
  const metrics = [
    { label: "Assigned", value: data?.assigned.length },
    { label: "Overdue", value: data?.overdue.length },
    { label: "Blocked", value: data?.blocked.length },
    { label: "Due this week", value: data?.upcoming.length },
  ];

  return (
    <div className="grid gap-6">
      {embedded ? null : (
        <PageHeader
          title="Overview"
          description={`${profile.firstName}, your work for ${profile.departments.map((department) => department.name).join(", ") || "Solektra Rwanda"}.`}
        />
      )}
      {canViewTasks ? (
        <section className="grid grid-cols-2 overflow-hidden rounded-panel border border-line bg-surface lg:grid-cols-4">
          {metrics.map((metric, index) => (
            <article
              key={metric.label}
              className={`border-line px-4 py-5 sm:px-5 ${index % 2 === 0 ? "border-r" : ""} ${index < 2 ? "border-b lg:border-b-0" : ""} ${index < metrics.length - 1 ? "lg:border-r" : ""}`}
            >
              <p className="text-[13px] text-neutral">{metric.label}</p>
              {report.isError ? (
                <p className="mt-2 text-[22px] font-semibold text-neutral">—</p>
              ) : metric.value === undefined ? (
                <span className="mt-3 block h-8 w-16 animate-pulse bg-cloud" />
              ) : (
                <p className="mt-2 text-[28px] font-semibold tracking-[-0.04em] tabular-nums sm:text-[32px]">{metric.value}</p>
              )}
            </article>
          ))}
        </section>
      ) : null}
      <section className="grid overflow-hidden rounded-panel border border-line bg-surface xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <div className="border-b border-line p-4 sm:p-5 xl:border-r xl:border-b-0">
          <h2 className="text-[15px] font-semibold">Assigned work</h2>
          {bars.length === 0 ? <p className="mt-4 text-[14px] text-neutral">No assigned work yet.</p> : null}
          {bars.length > 0 ? (
            <div className="mt-4">
              <DistributionBar title="Assigned work by stage" parts={bars.map(([status, count]) => ({ id: status, label: labelize(status), value: count, color: STATUS_COLORS[status] ?? "var(--t-neutral)" }))} />
            </div>
          ) : null}
          {teamId ? <TeamPanel teamId={teamId} /> : null}
        </div>
        <div className="divide-y divide-line">
          <div className="p-4 sm:p-5">
            <h2 className="text-[15px] font-semibold">Upcoming deadlines</h2>
            {(data?.upcoming.length ?? 0) === 0 ? <p className="mt-3 text-[14px] text-neutral">No deadlines in the next seven days.</p> : null}
            <ul className="mt-3 divide-y divide-line">
              {data?.upcoming.map((item) => (
                <li key={item.id} className="py-3 text-[14px]">
                  <span className="font-mono text-[12px] text-neutral">{item.reference}</span> {item.title}
                </li>
              ))}
            </ul>
          </div>
          <div className="p-4 sm:p-5">
            <h2 className="text-[15px] font-semibold">Recent activity</h2>
            {(data?.recentActivity.length ?? 0) === 0 ? <p className="mt-3 text-[14px] text-neutral">No recent activity.</p> : null}
            <ul className="mt-3 divide-y divide-line">
              {data?.recentActivity.map((item) => (
                <li key={item.id} className="py-3 text-[14px]">
                  <span className="font-medium">{item.actor}</span> {item.message}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

/** How the work is spread across the team the person leads. It shows load, not performance. */
function TeamPanel({ teamId }: { teamId: string }) {
  const team = useQuery(teamQuery(teamId));
  const data = team.data?.data;
  return (
    <section aria-label="Your team" className="mt-6 border-t border-line pt-4">
      <h2 className="text-[15px] font-semibold">{data ? `Your team: ${data.team.name}` : "Your team"}</h2>
      {data ? <p className="mt-1 text-[12px] text-neutral">{data.disclaimer}</p> : null}
      {team.isError ? <p role="alert" className="mt-3 text-[13px] text-danger-ink">The team could not be loaded.</p> : null}
      {data && data.members.length === 0 ? <p className="mt-3 text-[14px] text-neutral">This team has no members yet.</p> : null}
      {data && data.members.length > 0 ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">Open work for each team member, in alphabetical order</caption>
            <thead>
              <tr className="border-b border-line text-neutral">
                <th scope="col" className="py-2 pr-3 font-medium">Person</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Open</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Blocked</th>
                <th scope="col" className="py-2 text-right font-medium">Overdue</th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((member) => (
                <tr key={member.userId} className="border-b border-line">
                  <th scope="row" className="py-2 pr-3 font-medium">{member.name}</th>
                  <td className="tabular py-2 pr-3 text-right">{member.open}</td>
                  <td className="tabular py-2 pr-3 text-right">{member.blocked}</td>
                  <td className="tabular py-2 text-right">{member.overdue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}