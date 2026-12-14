import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CategoryChart, ChartFrame } from "../../components/charts/Charts";
import { DataTable } from "../../components/DataTable";
import { Button, SelectField } from "../../components/ui";
import { apiRequest } from "../../services/api/client";
import { change, formatDay, formatDays, formatHours, percent } from "./format";
import { personQuery, teamQuery, type PeriodParams } from "./queries";
import { StatStrip } from "./StatStrip";
import type { PersonInsight } from "./types";

interface Team {
  id: string;
  name: string;
}

function Dimension({ label, value, basis, trend, children }: { label: string; value: string; basis: string; trend: string; children?: React.ReactNode }) {
  return (
    <article className="grid content-start gap-1 border border-line bg-surface p-4">
      <h4 className="text-[12px] text-neutral">{label}</h4>
      <p className="text-[22px] font-semibold tracking-[-0.03em] tabular-nums">{value}</p>
      {children}
      <p className="text-[12px] text-neutral">{basis}</p>
      <p className="text-[12px] text-neutral">{trend}</p>
    </article>
  );
}

/** Several measures side by side, each set against the same person's previous period. There is no score and no comparison with other people. */
export function InsightPanel({ userId, period }: { userId: string; period: PeriodParams }) {
  const query = useQuery(personQuery(userId, period));
  if (query.isPending) return <p aria-busy="true" className="py-6 text-[13px] text-neutral">Loading insight</p>;
  if (query.isError || !query.data) {
    return (
      <p role="alert" className="py-6 text-[14px] text-danger-ink">
        This insight could not be loaded. You may not be allowed to see it, or the connection failed.
      </p>
    );
  }
  const data: PersonInsight = query.data.data;
  const { current, previous } = data;
  const weeks = data.weekly;
  return (
    <section aria-label={`Delivery insight for ${data.user.name}`} className="grid gap-4 border border-line bg-surface p-4">
      <header className="grid gap-1">
        <h3 className="text-[16px] font-semibold">{data.user.name}</h3>
        <p className="text-[12px] text-neutral">
          {formatDay(data.period.from)} to {formatDay(data.period.to)}, set against {formatDay(data.previousPeriod.from)} to {formatDay(data.previousPeriod.to)}.
        </p>
      </header>
      <ul className="grid gap-1 border-l-2 border-amber bg-amber-soft px-3 py-2 text-[13px] text-amber-ink" aria-label="How to read this">
        {data.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Dimension
          label="Finished work"
          value={`${current.delivered.count} ${current.delivered.count === 1 ? "ticket" : "tickets"}, ${current.delivered.points} points`}
          basis="Counts depend on how work was split into tickets."
          trend={change(current.delivered.count, previous.delivered.count, " tickets")}
        />
        <Dimension
          label="Complexity of finished work"
          value={current.complexity.average === null ? "—" : `${current.complexity.average} on average`}
          basis={`${current.complexity.highComplexity} ${current.complexity.highComplexity === 1 ? "ticket" : "tickets"} of complexity 4 or more.`}
          trend={change(current.complexity.average, previous.complexity.average)}
        />
        <Dimension
          label="Finished by the due date"
          value={percent(current.reliability.rate)}
          basis={`Of ${current.reliability.measured} finished ${current.reliability.measured === 1 ? "ticket" : "tickets"} that had a due date.`}
          trend={change(current.reliability.rate, previous.reliability.rate, "%")}
        />
        <Dimension
          label="Cycle time"
          value={formatDays(current.cycleTime.medianDays)}
          basis={`Median, from In progress to finished. 85th percentile ${formatDays(current.cycleTime.p85Days)}. ${current.cycleTime.measured} ${current.cycleTime.measured === 1 ? "ticket" : "tickets"} measured.`}
          trend={change(current.cycleTime.medianDays, previous.cycleTime.medianDays, " days")}
        />
        <Dimension label="Reopened work" value={String(current.reopened)} basis="Tickets finished and then moved back to open work in the period." trend={change(current.reopened, previous.reopened)} />
        <Dimension
          label="Wait in review"
          value={formatHours(current.reviewTurnaround.medianHours)}
          basis={`Median time this person's tickets waited in review. ${current.reviewTurnaround.visits} ${current.reviewTurnaround.visits === 1 ? "visit" : "visits"}.`}
          trend={change(current.reviewTurnaround.medianHours, previous.reviewTurnaround.medianHours, " hours")}
        />
      </div>

      <StatStrip
        items={[
          { label: "Open now", value: data.ownership.open },
          { label: "Blocked", value: data.ownership.blocked },
          { label: "Overdue", value: data.ownership.overdue },
          { label: `No change in ${data.ownership.staleDays} days`, value: data.ownership.stale, hint: "Started work only" },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartFrame title="Tickets and points finished each week" description="Twelve weeks, so recent weeks sit beside this person's earlier ones." series={[{ id: "delivered", label: "Tickets", color: "var(--t-primary)" }, { id: "points", label: "Points", color: "var(--t-teal)" }]} empty={weeks.every((week) => week.delivered === 0) ? "Nothing was finished in these weeks." : null}>
          <CategoryChart
            title="Tickets and points finished each week"
            rows={weeks.map((week) => ({ x: week.period, delivered: week.delivered, points: week.points }))}
            series={[
              { id: "delivered", label: "Tickets", color: "var(--t-primary)" },
              { id: "points", label: "Points", color: "var(--t-teal)" },
            ]}
            bars
            xLabel="Week starting Monday"
            formatX={formatDay}
          />
        </ChartFrame>
        <ChartFrame title="Share finished by the due date" description="Weeks with no dated tickets are left blank." empty={weeks.every((week) => week.onTimeRate === null) ? "No dated tickets were finished in these weeks." : null}>
          <CategoryChart
            title="Share of dated tickets finished by the due date, each week"
            rows={weeks.map((week) => ({ x: week.period, rate: week.onTimeRate }))}
            series={[{ id: "rate", label: "Finished by the due date (%)", color: "var(--t-primary)" }]}
            xLabel="Week starting Monday"
            yLabel="Percent"
            formatX={formatDay}
          />
        </ChartFrame>
      </div>
    </section>
  );
}

/** Workload by team, and for those allowed, one person's delivery insight. Members are listed by name, never by amount of work. */
export function People({ period, canViewInsight }: { period: PeriodParams; canViewInsight: boolean }) {
  const [teamId, setTeamId] = useState("");
  const [personId, setPersonId] = useState("");
  const teams = useQuery({ queryKey: ["teams"], queryFn: () => apiRequest<Team[]>("/teams") });
  const team = useQuery(teamQuery(teamId));
  const members = team.data?.data.members ?? [];

  return (
    <div className="grid gap-5">
      <section aria-label="Team workload" className="grid gap-3 border border-line bg-surface p-4">
        <h3 className="text-[14px] font-semibold">Team workload</h3>
        <SelectField
          label="Team"
          value={teamId}
          onChange={(event) => {
            setTeamId(event.target.value);
            setPersonId("");
          }}
        >
          <option value="">Select a team</option>
          {teams.data?.data.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        {team.data ? <p className="text-[13px] text-neutral">{team.data.data.disclaimer}</p> : null}
        <DataTable
          rows={members}
          loading={Boolean(teamId) && team.isPending}
          rowKey={(member) => member.userId}
          searchText={(member) => member.name}
          empty={teamId ? "This team has no members." : "Select a team to see how its work is spread."}
          caption="Team members in alphabetical order"
          columns={[
            { key: "name", header: "Person", render: (member) => member.name },
            { key: "open", header: "Open", render: (member) => <span className="tabular">{member.open}</span> },
            { key: "inProgress", header: "In progress or review", render: (member) => <span className="tabular">{member.inProgress}</span> },
            { key: "blocked", header: "Blocked", render: (member) => <span className="tabular">{member.blocked}</span> },
            { key: "overdue", header: "Overdue", render: (member) => <span className="tabular">{member.overdue}</span> },
            { key: "points", header: "Points", render: (member) => <span className="tabular">{member.points}</span> },
            ...(canViewInsight
              ? [
                  {
                    key: "insight",
                    header: "Delivery insight",
                    render: (member: { userId: string; name: string }) => (
                      <Button type="button" variant="ghost" aria-label={`View delivery insight for ${member.name}`} onClick={() => setPersonId(member.userId)}>
                        View
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </section>
      {canViewInsight && personId ? <InsightPanel userId={personId} period={period} /> : null}
      {!canViewInsight ? <p className="text-[12px] text-neutral">Delivery insight for individuals needs a separate permission.</p> : null}
    </div>
  );
}
