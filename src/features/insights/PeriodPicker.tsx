import { useMemo, useState } from "react";
import { Field, SelectField } from "../../components/ui";
import { kigaliToday } from "../engineering/planning/logic";
import type { PeriodParams } from "./queries";

type Preset = "7" | "30" | "90" | "custom";

function shift(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The period the person chose, as the dates the server expects. The server allows at most 180 days. */
export function usePeriod(initial: Preset = "30") {
  const [preset, setPreset] = useState<Preset>(initial);
  const [custom, setCustom] = useState<{ from: string; to: string }>({ from: "", to: "" });
  const params: PeriodParams = useMemo(() => {
    if (preset === "custom") return { from: custom.from || undefined, to: custom.to || undefined };
    const today = kigaliToday();
    return { from: shift(today, -(Number(preset) - 1)), to: today };
  }, [preset, custom]);
  return { preset, setPreset, custom, setCustom, params };
}

export type PeriodState = ReturnType<typeof usePeriod>;

export function PeriodPicker({ period }: { period: PeriodState }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <SelectField label="Period" value={period.preset} onChange={(event) => period.setPreset(event.target.value as Preset)}>
        <option value="7">Last 7 days</option>
        <option value="30">Last 30 days</option>
        <option value="90">Last 90 days</option>
        <option value="custom">Choose dates</option>
      </SelectField>
      {period.preset === "custom" ? (
        <>
          <Field label="From" type="date" value={period.custom.from} max={period.custom.to || undefined} onChange={(event) => period.setCustom({ ...period.custom, from: event.target.value })} />
          <Field label="To" type="date" value={period.custom.to} min={period.custom.from || undefined} onChange={(event) => period.setCustom({ ...period.custom, to: event.target.value })} />
        </>
      ) : null}
    </div>
  );
}
