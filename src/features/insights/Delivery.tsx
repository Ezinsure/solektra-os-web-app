import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DataTable } from "../../components/DataTable";
import { Button, SelectField } from "../../components/ui";
import { formatDay, percent } from "./format";
import { InsightPanel } from "./People";
import { PeriodPicker, usePeriod } from "./PeriodPicker";
import { peopleQuery } from "./queries";

/**
 * What each person finished in a period, and what they hold now, in one table.
 * The server decides who is listed: administrators see their departments, team leads see the teams they lead.
 * Rows come by name. The reader may sort by any column, but nothing here ranks or scores anyone.
 */
export function Delivery() {
  const period = usePeriod();
  const [departmentId, setDepartmentId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [personId, setPersonId] = useState("");
  const query = useQuery(peopleQuery(period.params, { departmentId: departmentId || undefined, teamId: teamId || undefined }));
  const data = query.data?.data;
  const teams = data?.filters.teams.filter((team) => !departmentId || team.departmentId === departmentId) ?? [];
  const departments = data?.filters.departments ?? [];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <PeriodPicker period={period} />
        {departments.length > 1 ? (
          <SelectField
            label="Department"
            value={departmentId}
            onChange={(event) => {
              setDepartmentId(event.target.value);
              setTeamId("");
              setPersonId("");
            }}
          >
            <option value="">All departments</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </SelectField>
        ) : null}
        {(data?.filters.teams.length ?? 0) > 0 ? (
          <SelectField
            label="Team"
            value={teamId}
            onChange={(event) => {
              setTeamId(event.target.value);
              setPersonId("");
            }}
          >
            <option value="">{(data?.filters.teams.length ?? 0) === 1 ? "My team" : "All teams"}</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </SelectField>
        ) : null}
      </div>

      {query.isError ? (
        <p role="alert" className="text-[14px] text-danger-ink">
          This report could not be loaded. You may not be allowed to see it, or the connection failed.
        </p>
      ) : null}
      {data ? (
        <p className="text-[13px] text-neutral">
          {formatDay(data.period.from)} to {formatDay(data.period.to)}. {data.disclaimer}
        </p>
      ) : null}
      {data?.truncated ? (
        <p role="status" className="border-l-2 border-amber bg-amber-soft px-3 py-2 text-[13px] text-amber-ink">
          More people match than one table lists. Choose a department or team to see the rest.
        </p>
      ) : null}

      <DataTable
        rows={data?.people ?? []}
        loading={query.isPending}
        rowKey={(person) => person.userId}
        searchText={(person) => person.name}
        empty="Nobody matches these filters."
        caption="People, with what they finished in the period"
        columns={[
          { key: "name", header: "Person", sortable: true, sortValue: (person) => person.name.toLowerCase(), render: (person) => <span className="font-medium">{person.name}</span> },
          { key: "finished", header: "Finished", sortable: true, sortValue: (person) => person.finished, render: (person) => <span className="tabular">{person.finished}</span> },
          { key: "points", header: "Points finished", sortable: true, sortValue: (person) => person.points, render: (person) => <span className="tabular">{person.points}</span> },
          {
            key: "onTime",
            header: "Finished by the due date",
            sortable: true,
            sortValue: (person) => person.onTimeRate ?? -1,
            render: (person) => (
              <span className="tabular">
                {percent(person.onTimeRate)}
                {person.onTimeMeasured > 0 ? <span className="ml-1 text-[12px] text-neutral">of {person.onTimeMeasured}</span> : null}
              </span>
            ),
          },
          { key: "open", header: "Open now", sortable: true, sortValue: (person) => person.open, render: (person) => <span className="tabular">{person.open}</span> },
          { key: "blocked", header: "Blocked", sortable: true, sortValue: (person) => person.blocked, render: (person) => <span className="tabular">{person.blocked}</span> },
          { key: "overdue", header: "Overdue", sortable: true, sortValue: (person) => person.overdue, render: (person) => <span className="tabular">{person.overdue}</span> },
          {
            key: "insight",
            header: "Detail",
            render: (person) => (
              <Button type="button" variant="ghost" aria-label={`View delivery insight for ${person.name}`} onClick={() => setPersonId(person.userId)}>
                View
              </Button>
            ),
          },
        ]}
      />
      {personId ? <InsightPanel userId={personId} period={period.params} /> : null}
    </div>
  );
}
