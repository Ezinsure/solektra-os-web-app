import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SelectField } from "../../components/ui";
import { apiRequest } from "../../services/api/client";
import { can, useSession } from "../../services/auth/session";
import { PeriodPicker, usePeriod } from "./PeriodPicker";
import { Portfolio } from "./Portfolio";

interface Department {
  id: string;
  name: string;
}

/**
 * Every project the person may see, as the Overview shows it. The server decides what is in scope:
 * a platform administrator gets every department, anyone else only the departments they hold the
 * reports permission in. The controls here can narrow that, never widen it.
 */
export function PortfolioPanel() {
  const { profile } = useSession();
  const period = usePeriod();
  const [departmentId, setDepartmentId] = useState("");
  const departments = useQuery({
    queryKey: ["departments"],
    enabled: can(profile, "departments.view"),
    queryFn: () => apiRequest<Department[]>("/departments"),
  });
  const options = departments.data?.data ?? [];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <PeriodPicker period={period} />
        {options.length > 1 ? (
          <SelectField label="Department" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
            <option value="">All my departments</option>
            {options.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </SelectField>
        ) : null}
      </div>
      <Portfolio period={period.params} departmentId={departmentId || undefined} canRecordHealth={false} onRecordHealth={() => undefined} />
    </div>
  );
}
