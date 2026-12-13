import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tabs } from "../components/Tabs";
import { Badge, Button, DataTable, Field, Modal, PageHeader, SelectField, statusTone } from "../components/ui";
import { labelize } from "../lib/engineering";
import { definitionsQuery, managementQuery } from "../features/insights/queries";
import { PeriodPicker, usePeriod } from "../features/insights/PeriodPicker";
import { People } from "../features/insights/People";
import { Portfolio } from "../features/insights/Portfolio";
import type { ProjectSummary } from "../features/insights/types";
import { apiRequest, ApiError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface Department {
  id: string;
  name: string;
}

const HEALTHS = ["HEALTHY", "AT_RISK", "DELAYED", "ON_HOLD", "COMPLETED"];

export function ReportsPage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const period = usePeriod();
  const [tab, setTab] = useState("portfolio");
  const [departmentId, setDepartmentId] = useState("");
  const [error, setError] = useState("");
  const [healthProject, setHealthProject] = useState<ProjectSummary | null>(null);
  const operational = can(profile, "tasks.view");

  const departments = useQuery({ queryKey: ["departments"], enabled: can(profile, "departments.view"), queryFn: () => apiRequest<Department[]>("/departments") });
  const management = useQuery(managementQuery(period.params, tab === "departments"));
  const definitions = useQuery(definitionsQuery(tab === "definitions"));

  const recordHealth = useMutation({
    mutationFn: (input: { id: string; health: string; note: string }) =>
      apiRequest(`/reporting/projects/${input.id}/health`, { method: "PATCH", body: JSON.stringify({ health: input.health, note: input.note }) }),
    onSuccess: async () => {
      setError("");
      setHealthProject(null);
      await queryClient.invalidateQueries({ queryKey: ["insights"] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not record project health."),
  });

  async function download(kind: "engineering" | "management") {
    const params = new URLSearchParams({ kind });
    if (period.params.from) params.set("from", period.params.from);
    if (period.params.to) params.set("to", period.params.to);
    if (departmentId && kind === "engineering") params.set("departmentId", departmentId);
    const exported = await apiRequest<{ filename: string; csv: string }>(`/reporting/export?${params.toString()}`);
    const blob = new Blob([exported.data.csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = exported.data.filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  const tabs = [
    { id: "portfolio", label: "Portfolio" },
    { id: "departments", label: "Departments" },
    ...(operational ? [{ id: "people", label: "People" }] : []),
    { id: "definitions", label: "Metric definitions" },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader title="Reports" description="Dates use Africa/Kigali. These views describe how work flows. They do not rank people." />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <PeriodPicker period={period} />
          {tab === "portfolio" && (departments.data?.data.length ?? 0) > 1 ? (
            <SelectField label="Department" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
              <option value="">All departments</option>
              {departments.data?.data.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </SelectField>
          ) : null}
        </div>
        {can(profile, "reports.export") && (tab === "portfolio" || tab === "departments") ? (
          <Button type="button" variant="secondary" onClick={() => void download(tab === "portfolio" ? "engineering" : "management")}>
            Export as a spreadsheet
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-[13px] text-danger-ink">
          {error}
        </p>
      ) : null}

      <Tabs label="Report views" tabs={tabs} active={tab} onChange={setTab}>
        {tab === "portfolio" ? <Portfolio period={period.params} departmentId={departmentId || undefined} canRecordHealth={can(profile, "projects.update")} onRecordHealth={setHealthProject} /> : null}
        {tab === "departments" ? (
          <div className="grid gap-3">
            <p className="text-[13px] text-neutral">{management.data?.data.disclaimer}</p>
            <DataTable
              rows={management.data?.data.departments ?? []}
              loading={management.isPending}
              rowKey={(department) => department.departmentId}
              searchText={(department) => `${department.department} ${department.health}`}
              caption="Departments"
              columns={[
                { key: "department", header: "Department", sortable: true, sortValue: (department) => department.department, render: (department) => <span className="font-medium">{department.department}</span> },
                { key: "active", header: "Active projects", sortable: true, sortValue: (department) => department.activeProjects, render: (department) => <span className="tabular">{department.activeProjects}</span> },
                { key: "health", header: "Health", sortable: true, sortValue: (department) => department.health, render: (department) => <Badge tone={statusTone(department.health)}>{labelize(department.health)}</Badge> },
                { key: "overdue", header: "Overdue", sortable: true, sortValue: (department) => department.overdue, render: (department) => <span className="tabular">{department.overdue}</span> },
                { key: "blocked", header: "Blocked", sortable: true, sortValue: (department) => department.blocked, render: (department) => <span className="tabular">{department.blocked}</span> },
                { key: "completed", header: "Finished in the period", sortable: true, sortValue: (department) => department.completed, render: (department) => <span className="tabular">{department.completed}</span> },
              ]}
            />
          </div>
        ) : null}
        {tab === "people" ? <People period={period.params} canViewInsight={can(profile, "performance.view")} /> : null}
        {tab === "definitions" ? (
          <ul className="grid gap-4" aria-label="Metric definitions">
            {definitions.data?.data.map((metric) => (
              <li key={metric.name} className="grid gap-1 border-b border-line pb-4 text-[14px]">
                <p className="font-medium">{metric.name}</p>
                <p className="text-[13px] text-neutral">{metric.purpose}</p>
                <p className="text-[13px]"><span className="text-neutral">Calculation: </span>{metric.calculation}</p>
                <p className="text-[13px]"><span className="text-neutral">Period: </span>{metric.period}</p>
                <p className="text-[13px]"><span className="text-neutral">Limits: </span>{metric.limitations}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </Tabs>

      <Modal error={error} open={Boolean(healthProject)} title={healthProject ? `Health for ${healthProject.name}` : "Project health"} onClose={() => setHealthProject(null)}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!healthProject) return;
            const form = new FormData(event.currentTarget);
            recordHealth.mutate({ id: healthProject.id, health: String(form.get("health")), note: String(form.get("note")) });
          }}
        >
          <SelectField label="Manual health" name="health" defaultValue={healthProject?.health}>
            {HEALTHS.map((health) => (
              <option key={health} value={health}>
                {labelize(health)}
              </option>
            ))}
          </SelectField>
          <Field label="Explanation" name="note" required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setHealthProject(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={recordHealth.isPending} loadingLabel="Recording">
              Record
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
