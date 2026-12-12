import { useQuery } from "@tanstack/react-query";
import { Badge, PageHeader, statusTone } from "../components/ui";
import { apiRequest } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface PersonalReport {
  assigned: { id: string; reference: string; title: string; status: string; project: string }[];
  overdue: { id: string; reference: string; title: string; dueDate: string }[];
  upcoming: { id: string; reference: string; title: string; dueDate: string }[];
  blocked: { id: string; reference: string; title: string }[];
  pendingReviews: { id: string; title: string; status: string }[];
  recentActivity: { id: string; message: string; actor: string; createdAt: string }[];
}

export function HomePage() {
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
  const max = Math.max(1, ...bars.map(([, count]) => count));
  const canViewTasks = can(profile, "tasks.view");
  const metrics = [
    { label: "Assigned", value: data?.assigned.length },
    { label: "Overdue", value: data?.overdue.length },
    { label: "Blocked", value: data?.blocked.length },
    { label: "Pending reviews", value: data?.pendingReviews.length },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Overview"
        description={`${profile.firstName}, your work for ${profile.departments.map((department) => department.name).join(", ") || "Solektra Rwanda"}.`}
      />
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
          <div className="mt-4 flex h-48 items-end gap-3 overflow-x-auto">
            {bars.map(([status, count]) => (
              <div key={status} className="flex min-w-16 flex-1 flex-col items-center gap-2">
                <span className="text-[12px] font-medium tabular-nums">{count}</span>
                <div className="flex h-32 w-full items-end">
                  <div className="w-full bg-primary/80" style={{ height: `${(count / max) * 100}%` }} />
                </div>
                <Badge tone={statusTone(status)}>{status}</Badge>
              </div>
            ))}
          </div>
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
