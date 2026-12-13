import { useQuery } from "@tanstack/react-query";
import { CategoryChart, ChartFrame, DistributionBar, ScatterChart, type Row } from "../../components/charts/Charts";
import { Progress } from "../../components/Progress";
import { Badge, Empty, statusTone } from "../../components/ui";
import { labelize } from "../../lib/engineering";
import { formatDate } from "../../lib/format";
import { FLOW_SERIES, formatDay, formatDays, PRIORITY_COLORS, STATUS_COLORS } from "./format";
import { PeriodPicker, usePeriod } from "./PeriodPicker";
import { overviewQuery } from "./queries";
import { StatStrip } from "./StatStrip";
import type { ProjectOverview as Overview, TicketLine } from "./types";

function TicketList({ title, empty, items, onOpen, note }: { title: string; empty: string; items: Array<{ id: string; reference: string; title: string; note?: string }>; onOpen: (id: string) => void; note?: string }) {
  return (
    <section aria-label={title} className="grid content-start gap-2 border border-line bg-surface p-4">
      <h3 className="text-[14px] font-semibold">{title}</h3>
      {note ? <p className="text-[12px] text-neutral">{note}</p> : null}
      {items.length === 0 ? (
        <p className="py-3 text-[13px] text-neutral">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="flex items-baseline gap-3 py-2 text-[13px]">
              <span className="w-20 shrink-0 font-mono text-[12px] text-neutral">{item.reference}</span>
              <button type="button" onClick={() => onOpen(item.id)} className="min-w-0 flex-1 truncate text-left text-primary hover:underline" aria-label={`Open ${item.reference}: ${item.title}`}>
                {item.title}
              </button>
              {item.note ? <span className="shrink-0 text-[12px] text-neutral">{item.note}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const dueNote = (item: TicketLine) => (item.dueDate ? formatDate(item.dueDate) : "");

function flowRows(data: Overview): Row[] {
  return data.cumulativeFlow.map((day) => ({ x: day.date, backlog: day.backlog, todo: day.todo, progress: day.progress, review: day.review, blocked: day.blocked, done: day.done }));
}

/** The project's overview: figures, flow charts, deadlines, and workload. Every figure is computed by the server from the stage history. */
export function ProjectOverview({ projectId, onOpen }: { projectId: string; onOpen: (id: string) => void }) {
  const period = usePeriod();
  const query = useQuery(overviewQuery(projectId, period.params));
  const data = query.data?.data;
  const summary = data?.summary;

  const cycle = data?.cycleTime;
  const flatFlow = data ? flowRows(data).every((row) => FLOW_SERIES.every((series) => row[series.id] === 0)) : false;
  const weeksEmpty = data ? data.createdVersusResolved.every((week) => week.created === 0 && week.resolved === 0) : false;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="text-[16px] font-semibold">Overview</h2>
          <p className="text-[12px] text-neutral">Dates use Africa/Kigali. Charts show the chosen period. Figures about open work are as of now.</p>
        </div>
        <PeriodPicker period={period} />
      </div>

      {query.isError ? (
        <p role="alert" className="py-6 text-[14px] text-danger-ink">
          The overview could not be loaded. Check your connection and try again.
        </p>
      ) : null}

      <StatStrip
        loading={query.isPending}
        items={[
          { label: "Progress", value: summary?.progress === null || summary?.progress === undefined ? "—" : `${summary.progress}%`, hint: summary ? `${summary.donePoints} of ${summary.points} points` : undefined },
          { label: "Open", value: summary?.open, hint: summary ? `${summary.total} in total` : undefined },
          { label: "Done", value: summary?.done },
          { label: "Overdue", value: summary?.overdue },
          { label: "Blocked", value: summary?.blocked },
          { label: "Reopened", value: data?.reopened, hint: "in the period" },
        ]}
      />

      {summary ? (
        <section aria-label="Health" className="grid gap-3 border border-line bg-surface p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="grid content-start gap-2">
            <h3 className="flex items-center gap-2 text-[14px] font-semibold">
              Health <Badge tone={statusTone(summary.health)}>{labelize(summary.health)}</Badge>
            </h3>
            <Progress value={summary.progress ?? 0} label={`Progress of ${summary.name} by complexity`} />
            <p className="text-[12px] text-neutral">{summary.progress === null ? "Nothing is estimated yet." : `${summary.progress}% of estimated effort is finished.`}</p>
          </div>
          <ul className="grid gap-1 text-[13px] text-neutral">
            {summary.factors.map((factor) => (
              <li key={factor}>{factor}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-label="Tickets by status" className="grid content-start gap-3 border border-line bg-surface p-4">
          <h3 className="text-[14px] font-semibold">Tickets by status</h3>
          {data ? (
            <DistributionBar title="Tickets by status" parts={Object.entries(data.byStatus).map(([status, value]) => ({ id: status, label: labelize(status), value, color: STATUS_COLORS[status] ?? "var(--t-neutral)" }))} />
          ) : (
            <p className="text-[13px] text-neutral">Loading</p>
          )}
        </section>
        <section aria-label="Open tickets by priority" className="grid content-start gap-3 border border-line bg-surface p-4">
          <h3 className="text-[14px] font-semibold">Open tickets by priority</h3>
          {data ? (
            <DistributionBar title="Open tickets by priority" parts={["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((priority) => ({ id: priority, label: labelize(priority), value: data.byPriority[priority] ?? 0, color: PRIORITY_COLORS[priority] }))} />
          ) : (
            <p className="text-[13px] text-neutral">Loading</p>
          )}
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <ChartFrame
          title="Created versus resolved"
          description="Tickets created and tickets finished each week. When the blue line stays above the green one, work arrives faster than it is finished."
          loading={query.isPending}
          error={query.isError}
          empty={weeksEmpty ? "No tickets were created or finished in this period." : null}
          series={[
            { id: "created", label: "Created", color: "var(--t-primary)" },
            { id: "resolved", label: "Resolved", color: "var(--t-teal)" },
          ]}
        >
          {data ? (
            <CategoryChart
              title="Created versus resolved by week"
              rows={data.createdVersusResolved.map((week) => ({ x: week.period, created: week.created, resolved: week.resolved }))}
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

        <ChartFrame
          title="Cumulative flow"
          description="How many tickets were in each stage at the end of each day. A band that keeps widening shows where work is piling up."
          loading={query.isPending}
          error={query.isError}
          empty={flatFlow ? "There is no stage history in this period." : null}
          series={[...FLOW_SERIES].reverse()}
        >
          {data ? <CategoryChart title="Cumulative flow by day" rows={flowRows(data)} series={FLOW_SERIES} stacked area xLabel="Day" yLabel="Tickets" formatX={formatDay} /> : null}
        </ChartFrame>

        <ChartFrame
          title="Cycle time"
          description="Days from the first time a ticket was In progress until it was finished, for tickets finished in the period."
          loading={query.isPending}
          error={query.isError}
          empty={cycle && cycle.measured === 0 ? "No ticket that was started and finished in this period." : null}
        >
          {cycle ? (
            <div className="grid gap-3">
              <p className="text-[13px]">
                Median <strong className="tabular">{formatDays(cycle.medianDays)}</strong>, 85th percentile <strong className="tabular">{formatDays(cycle.p85Days)}</strong>. {cycle.measured} of {cycle.finished} finished {cycle.finished === 1 ? "ticket was" : "tickets were"} measured. Median lead time from creation: {formatDays(cycle.leadTimeMedianDays)}.
              </p>
              <ScatterChart
                title="Cycle time of each finished ticket"
                points={cycle.tickets.filter((ticket) => ticket.days !== null).map((ticket) => ({ id: ticket.id, t: Date.parse(ticket.completedAt), y: ticket.days as number, label: `${ticket.reference} ${ticket.title}` }))}
                lines={[
                  ...(cycle.medianDays !== null ? [{ label: "Median", y: cycle.medianDays, color: "var(--t-teal)" }] : []),
                  ...(cycle.p85Days !== null ? [{ label: "85th percentile", y: cycle.p85Days, color: "var(--t-amber)" }] : []),
                ]}
                xLabel="Finished on"
                yLabel="Days"
                formatT={(t) => formatDay(new Date(t).toISOString().slice(0, 10))}
              />
            </div>
          ) : null}
        </ChartFrame>

        <ChartFrame
          title="Time in stage"
          description="The median time a ticket stayed in each stage before it moved on, for stays that ended in the period. Tall bars show where tickets wait."
          loading={query.isPending}
          error={query.isError}
          empty={data && data.timeInStage.length === 0 ? "No ticket changed stage in this period." : null}
        >
          {data ? (
            <CategoryChart
              title="Median hours in each stage"
              rows={data.timeInStage.map((row) => ({ x: row.status, hours: row.medianHours }))}
              series={[{ id: "hours", label: "Median hours", color: "var(--t-primary)" }]}
              bars
              yLabel="Hours"
              formatX={labelize}
              formatY={(value) => (value >= 48 ? `${Math.round(value / 24)}d` : `${value}h`)}
            />
          ) : null}
        </ChartFrame>
      </div>

      {data?.burndown ? (
        <ChartFrame title={`Burndown of ${data.burndown.sprint.name}`} description={data.burndown.note} series={[{ id: "remaining", label: "Remaining points", color: "var(--t-primary)" }, { id: "ideal", label: "Ideal", color: "var(--t-neutral)", dashed: true }]}>
          <CategoryChart
            title={`Burndown of ${data.burndown.sprint.name}`}
            rows={data.burndown.days.map((day) => ({ x: day.date, remaining: day.remaining, ideal: day.ideal }))}
            series={[
              { id: "ideal", label: "Ideal", color: "var(--t-neutral)", dashed: true },
              { id: "remaining", label: "Remaining points", color: "var(--t-primary)" },
            ]}
            xLabel="Day"
            yLabel="Points"
            formatX={formatDay}
          />
        </ChartFrame>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <TicketList
          title="Blocked tickets"
          note={data ? `${data.wip.inProgress} in progress and ${data.wip.inReview} in review right now. The oldest blocks are listed first.` : undefined}
          empty="Nothing is blocked."
          items={(data?.blockedTickets ?? []).map((ticket) => ({ id: ticket.id, reference: ticket.reference, title: ticket.title, note: ticket.days === null ? "" : `${ticket.days} ${ticket.days === 1 ? "day" : "days"}` }))}
          onOpen={onOpen}
        />
        <TicketList title="Overdue" empty="Nothing is overdue." items={(data?.overdue ?? []).map((ticket) => ({ id: ticket.id, reference: ticket.reference, title: ticket.title, note: dueNote(ticket) }))} onOpen={onOpen} />
        <TicketList title="Due in the next two weeks" empty="No deadlines in the next two weeks." items={(data?.upcoming ?? []).map((ticket) => ({ id: ticket.id, reference: ticket.reference, title: ticket.title, note: dueNote(ticket) }))} onOpen={onOpen} />
        <section aria-label="Recent activity" className="grid content-start gap-2 border border-line bg-surface p-4">
          <h3 className="text-[14px] font-semibold">Recent activity</h3>
          {(data?.recentActivity.length ?? 0) === 0 ? <p className="py-3 text-[13px] text-neutral">No activity yet.</p> : null}
          <ul className="divide-y divide-line">
            {data?.recentActivity.map((entry) => (
              <li key={entry.id} className="py-2 text-[13px]">
                <span className="font-medium">{entry.actor}</span> {entry.message}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-label="Open work by person" className="grid gap-2 border border-line bg-surface p-4">
        <h3 className="text-[14px] font-semibold">Open work by person</h3>
        <p className="text-[12px] text-neutral">{data?.workload.disclaimer}</p>
        {data && data.workload.people.length === 0 ? <Empty>No open work.</Empty> : null}
        {data && data.workload.people.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <caption className="sr-only">Open work by person, in alphabetical order</caption>
              <thead>
                <tr className="border-b border-line text-neutral">
                  <th scope="col" className="py-2 pr-3 font-medium">Person</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Open</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">In progress or review</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Blocked</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Overdue</th>
                  <th scope="col" className="py-2 text-right font-medium">Points</th>
                </tr>
              </thead>
              <tbody>
                {data.workload.people.map((person) => (
                  <tr key={person.userId ?? "unassigned"} className="border-b border-line">
                    <th scope="row" className="py-2 pr-3 font-medium">{person.name ?? "Unassigned"}</th>
                    <td className="tabular py-2 pr-3 text-right">{person.open}</td>
                    <td className="tabular py-2 pr-3 text-right">{person.inProgress}</td>
                    <td className="tabular py-2 pr-3 text-right">{person.blocked}</td>
                    <td className="tabular py-2 pr-3 text-right">{person.overdue}</td>
                    <td className="tabular py-2 text-right">{person.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
