import { useQuery } from "@tanstack/react-query";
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

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-[28px] font-semibold">Home</h1>
        <p className="mt-1 text-[14px] text-neutral">
          {profile.firstName}, your work for {profile.departments.map((department) => department.name).join(", ") || "Solektra Rwanda"}.
        </p>
      </header>
      {data ? (
        <section className="grid gap-4 md:grid-cols-4">
          <Card label="Assigned" value={String(data.assigned.length)} />
          <Card label="Overdue" value={String(data.overdue.length)} />
          <Card label="Blocked" value={String(data.blocked.length)} />
          <Card label="Pending reviews" value={String(data.pendingReviews.length)} />
        </section>
      ) : null}
      <section className="grid gap-4 lg:grid-cols-2">
        <List title="Upcoming deadlines" empty="No deadlines in the next seven days." rows={data?.upcoming.map((item) => `${item.reference} ${item.title}`) ?? []} />
        <List title="Recent activity" empty="No recent activity." rows={data?.recentActivity.map((item) => `${item.actor}: ${item.message}`) ?? []} />
      </section>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-[12px] border border-line bg-surface p-5">
      <p className="text-[12px] text-neutral">{label}</p>
      <p className="mt-2 text-[24px] font-semibold">{value}</p>
    </article>
  );
}

function List({ title, empty, rows }: { title: string; empty: string; rows: string[] }) {
  return (
    <section className="rounded-[12px] border border-line bg-surface p-5">
      <h2 className="text-[16px] font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="mt-3 text-[14px] text-neutral">{empty}</p> : null}
      <ul className="mt-3 grid gap-2">
        {rows.map((row) => (
          <li key={row} className="text-[14px]">
            {row}
          </li>
        ))}
      </ul>
    </section>
  );
}
