import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { SkeletonLines } from "../Skeleton";
import { formatNumber, labelStep, linear, niceTicks } from "./scale";

export interface Series {
  id: string;
  label: string;
  /** A CSS colour. Use design tokens such as `var(--t-primary)`. */
  color: string;
  dashed?: boolean;
}

/** One category on the x axis with a value per series. A null value leaves a gap. */
export type Row = { x: string } & Record<string, number | string | null>;

const MARGIN = { top: 12, right: 14, bottom: 34, left: 44 };
const AXIS_TEXT = "fill-neutral text-[11px]";

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => setWidth(Math.round(entries[0].contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width || 640];
}

/** Title, legend, and the loading, error, and empty states shared by every chart. */
export function ChartFrame({
  title,
  description,
  series,
  loading,
  error,
  empty,
  children,
  actions,
}: {
  title: string;
  description?: string;
  series?: Series[];
  loading?: boolean;
  error?: boolean;
  /** A message when there is nothing to draw. */
  empty?: string | null;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section aria-label={title} className="grid gap-3 border border-line bg-surface p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 className="text-[14px] font-semibold">{title}</h3>
          {description ? <p className="max-w-2xl text-[12px] text-neutral">{description}</p> : null}
        </div>
        {actions}
      </header>
      {series && series.length > 1 && !loading && !error && !empty ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]" aria-label="Legend">
          {series.map((entry) => (
            <li key={entry.id} className="flex items-center gap-1.5">
              <svg width="18" height="8" aria-hidden="true">
                <line x1="0" x2="18" y1="4" y2="4" stroke={entry.color} strokeWidth="3" strokeDasharray={entry.dashed ? "4 3" : undefined} />
              </svg>
              {entry.label}
            </li>
          ))}
        </ul>
      ) : null}
      {loading ? (
        <div aria-busy="true" aria-label={`Loading ${title}`}>
          <SkeletonLines lines={5} />
        </div>
      ) : error ? (
        <p role="alert" className="py-8 text-center text-[13px] text-danger-ink">
          This chart could not be loaded. Check your connection and try again.
        </p>
      ) : empty ? (
        <p className="py-8 text-center text-[13px] text-neutral">{empty}</p>
      ) : (
        children
      )}
    </section>
  );
}

function DataTable({ title, rows, series, formatX }: { title: string; rows: Row[]; series: Series[]; formatX: (x: string) => string }) {
  return (
    <table className="sr-only">
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">Period</th>
          {series.map((entry) => (
            <th key={entry.id} scope="col">
              {entry.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.x}>
            <th scope="row">{formatX(row.x)}</th>
            {series.map((entry) => (
              <td key={entry.id}>{row[entry.id] ?? "no data"}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Tooltip({ left, title, lines }: { left: number; title: string; lines: Array<{ label: string; value: string; color?: string }> }) {
  return (
    <div className="pointer-events-none absolute top-2 z-10 min-w-[8rem] border border-line-strong bg-surface px-2.5 py-1.5 text-[12px] shadow-pop" style={{ left, transform: "translateX(-50%)" }}>
      <p className="mb-1 font-semibold">{title}</p>
      {lines.map((line) => (
        <p key={line.label} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-neutral">
            {line.color ? <span className="inline-block h-2 w-2" style={{ background: line.color }} aria-hidden="true" /> : null}
            {line.label}
          </span>
          <span className="tabular font-medium">{line.value}</span>
        </p>
      ))}
    </div>
  );
}

interface CategoryChartProps {
  title: string;
  rows: Row[];
  /** Listed bottom to top when stacked. */
  series: Series[];
  stacked?: boolean;
  /** Fill the area under each line. Stacks when `stacked` is set. */
  area?: boolean;
  xLabel?: string;
  yLabel?: string;
  formatX?: (x: string) => string;
  formatY?: (value: number) => string;
  height?: number;
  /** Draws the chart as bars instead of lines. */
  bars?: boolean;
}

/** Line, area, and bar charts over categories such as days or weeks, with axes, gridlines, a tooltip, and a data table for screen readers. */
export function CategoryChart({ title, rows, series, stacked = false, area = false, bars = false, xLabel, yLabel, formatX = (x) => x, formatY = formatNumber, height = 240 }: CategoryChartProps) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const describedBy = useId();
  const plot = { left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom };
  const plotWidth = plot.right - plot.left;
  const count = rows.length;

  const stacks = useMemo(() => {
    // The top and bottom of each series at each category.
    return rows.map((row) => {
      let base = 0;
      const out: Record<string, { y0: number; y1: number; value: number | null }> = {};
      for (const entry of series) {
        const value = typeof row[entry.id] === "number" ? (row[entry.id] as number) : null;
        const y0 = stacked ? base : 0;
        const y1 = stacked ? base + (value ?? 0) : (value ?? 0);
        if (stacked) base = y1;
        out[entry.id] = { y0, y1, value };
      }
      return out;
    });
  }, [rows, series, stacked]);

  const max = Math.max(0, ...stacks.flatMap((stack) => Object.values(stack).map((cell) => cell.y1)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const y = linear(0, top, plot.bottom, plot.top);
  const slot = plotWidth / Math.max(1, count);
  const xAt = (index: number) => (bars ? plot.left + slot * (index + 0.5) : count === 1 ? plot.left + plotWidth / 2 : plot.left + (plotWidth * index) / (count - 1));
  const step = labelStep(count, plotWidth);

  function indexAtPointer(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = box.width ? width / box.width : 1;
    const position = (event.clientX - box.left) * scale;
    const index = bars ? Math.floor((position - plot.left) / slot) : Math.round(((position - plot.left) / plotWidth) * (count - 1));
    return Math.min(count - 1, Math.max(0, index));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") setActive((current) => Math.min(count - 1, (current ?? -1) + 1));
    else if (event.key === "ArrowLeft") setActive((current) => Math.max(0, (current ?? count) - 1));
    else if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(count - 1);
    else if (event.key === "Escape") setActive(null);
    else return;
    event.preventDefault();
  }

  const activeRow = active !== null ? rows[active] : null;
  const barWidth = stacked ? slot * 0.62 : (slot * 0.7) / Math.max(1, series.length);

  return (
    <div
      ref={ref}
      className="relative outline-offset-4"
      tabIndex={0}
      role="group"
      aria-label={`${title}. Use the left and right arrow keys to read each value.`}
      aria-describedby={describedBy}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
    >
      <svg width="100%" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} onPointerMove={(event) => setActive(indexAtPointer(event))} onPointerLeave={() => setActive(null)}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={plot.left} x2={plot.right} y1={y(tick)} y2={y(tick)} stroke="var(--t-line)" strokeWidth="1" />
            <text x={plot.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle" className={AXIS_TEXT}>
              {formatY(tick)}
            </text>
          </g>
        ))}
        <line x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} stroke="var(--t-line-strong)" strokeWidth="1" />
        {rows.map((row, index) =>
          index % step === 0 ? (
            <text key={row.x} x={xAt(index)} y={plot.bottom + 16} textAnchor="middle" className={AXIS_TEXT}>
              {formatX(row.x)}
            </text>
          ) : null,
        )}
        {xLabel ? (
          <text x={(plot.left + plot.right) / 2} y={height - 3} textAnchor="middle" className={AXIS_TEXT}>
            {xLabel}
          </text>
        ) : null}
        {yLabel ? (
          <text transform={`translate(11 ${(plot.top + plot.bottom) / 2}) rotate(-90)`} textAnchor="middle" className={AXIS_TEXT}>
            {yLabel}
          </text>
        ) : null}

        {bars
          ? rows.map((row, index) =>
              series.map((entry, seriesIndex) => {
                const cell = stacks[index][entry.id];
                if (cell.value === null || cell.value === 0) return null;
                const x = stacked ? xAt(index) - barWidth / 2 : xAt(index) - (barWidth * series.length) / 2 + seriesIndex * barWidth;
                return <rect key={`${row.x}-${entry.id}`} x={x} y={y(cell.y1)} width={Math.max(1, barWidth - 1)} height={Math.max(0, y(cell.y0) - y(cell.y1))} fill={entry.color} opacity={active === null || active === index ? 1 : 0.55} />;
              }),
            )
          : series.map((entry) => {
              const segments: Array<Array<[number, number, number]>> = [[]];
              rows.forEach((_, index) => {
                const cell = stacks[index][entry.id];
                if (cell.value === null) segments.push([]);
                else segments[segments.length - 1].push([xAt(index), y(cell.y1), y(cell.y0)]);
              });
              return (
                <g key={entry.id}>
                  {segments
                    .filter((segment) => segment.length > 0)
                    .map((segment, index) => (
                      <g key={index}>
                        {area ? <polygon points={[...segment.map(([px, py]) => `${px},${py}`), ...[...segment].reverse().map(([px, , baseline]) => `${px},${baseline}`)].join(" ")} fill={entry.color} opacity={stacked ? 0.85 : 0.18} /> : null}
                        <polyline points={segment.map(([px, py]) => `${px},${py}`).join(" ")} fill="none" stroke={entry.color} strokeWidth={stacked && area ? 1 : 2} strokeDasharray={entry.dashed ? "5 4" : undefined} strokeLinejoin="round" />
                        {segment.length === 1 ? <circle cx={segment[0][0]} cy={segment[0][1]} r="3" fill={entry.color} /> : null}
                      </g>
                    ))}
                </g>
              );
            })}

        {active !== null ? (
          <g>
            <line x1={xAt(active)} x2={xAt(active)} y1={plot.top} y2={plot.bottom} stroke="var(--t-line-strong)" strokeDasharray="3 3" />
            {!bars && !stacked
              ? series.map((entry) => {
                  const cell = stacks[active][entry.id];
                  return cell.value === null ? null : <circle key={entry.id} cx={xAt(active)} cy={y(cell.y1)} r="4" fill="var(--t-surface)" stroke={entry.color} strokeWidth="2" />;
                })
              : null}
          </g>
        ) : null}
      </svg>
      {activeRow ? (
        <Tooltip
          left={Math.min(Math.max(xAt(active!) * (ref.current ? ref.current.clientWidth / width : 1), 70), (ref.current?.clientWidth ?? width) - 70)}
          title={formatX(activeRow.x)}
          lines={[...series].reverse().map((entry) => ({ label: entry.label, color: entry.color, value: stacks[active!][entry.id].value === null ? "No data" : formatY(stacks[active!][entry.id].value as number) }))}
        />
      ) : null}
      <p id={describedBy} className="sr-only">
        {rows.length} points from {formatX(rows[0]?.x ?? "")} to {formatX(rows[rows.length - 1]?.x ?? "")}. A table of the same values follows.
      </p>
      <DataTable title={title} rows={rows} series={series} formatX={formatX} />
    </div>
  );
}

export interface ScatterPoint {
  id: string;
  /** A time in milliseconds. */
  t: number;
  y: number;
  label: string;
}

/** Individual items over time, with horizontal reference lines such as the median and the 85th percentile. */
export function ScatterChart({
  title,
  points,
  lines = [],
  xLabel,
  yLabel,
  formatT,
  formatY = formatNumber,
  height = 260,
}: {
  title: string;
  points: ScatterPoint[];
  lines?: Array<{ label: string; y: number; color: string }>;
  xLabel?: string;
  yLabel?: string;
  formatT: (t: number) => string;
  formatY?: (value: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<string | null>(null);
  const plot = { left: MARGIN.left, right: width - MARGIN.right, top: MARGIN.top, bottom: height - MARGIN.bottom };
  const max = Math.max(0, ...points.map((point) => point.y), ...lines.map((line) => line.y));
  const ticks = niceTicks(max);
  const y = linear(0, ticks[ticks.length - 1], plot.bottom, plot.top);
  const times = points.map((point) => point.t);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const x = linear(first, last === first ? first + 1 : last, plot.left + 8, plot.right - 8);
  const tickCount = Math.min(5, Math.max(2, Math.floor((plot.right - plot.left) / 110)));
  const xTicks = Array.from({ length: tickCount }, (_, index) => first + ((last - first) * index) / Math.max(1, tickCount - 1));
  const current = points.find((point) => point.id === active) ?? null;
  const scale = ref.current ? ref.current.clientWidth / width : 1;

  return (
    <div ref={ref} className="relative">
      <svg width="100%" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={plot.left} x2={plot.right} y1={y(tick)} y2={y(tick)} stroke="var(--t-line)" />
            <text x={plot.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle" className={AXIS_TEXT}>
              {formatY(tick)}
            </text>
          </g>
        ))}
        <line x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} stroke="var(--t-line-strong)" />
        {xTicks.map((tick) => (
          <text key={tick} x={x(tick)} y={plot.bottom + 16} textAnchor="middle" className={AXIS_TEXT}>
            {formatT(tick)}
          </text>
        ))}
        {xLabel ? (
          <text x={(plot.left + plot.right) / 2} y={height - 3} textAnchor="middle" className={AXIS_TEXT}>
            {xLabel}
          </text>
        ) : null}
        {yLabel ? (
          <text transform={`translate(11 ${(plot.top + plot.bottom) / 2}) rotate(-90)`} textAnchor="middle" className={AXIS_TEXT}>
            {yLabel}
          </text>
        ) : null}
        {lines.map((line) => (
          <g key={line.label}>
            <line x1={plot.left} x2={plot.right} y1={y(line.y)} y2={y(line.y)} stroke={line.color} strokeWidth="1.5" strokeDasharray="6 4" />
            <text x={plot.right} y={y(line.y) - 4} textAnchor="end" className={AXIS_TEXT} fill={line.color}>
              {line.label}
            </text>
          </g>
        ))}
        {points.map((point) => (
          <circle
            key={point.id}
            cx={x(point.t)}
            cy={y(point.y)}
            r={active === point.id ? 6 : 4}
            fill="var(--t-primary)"
            fillOpacity="0.65"
            stroke="var(--t-primary)"
            tabIndex={0}
            aria-label={`${point.label}, ${formatY(point.y)} days, finished ${formatT(point.t)}`}
            onPointerEnter={() => setActive(point.id)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(point.id)}
            onBlur={() => setActive(null)}
          />
        ))}
      </svg>
      {current ? <Tooltip left={Math.min(Math.max(x(current.t) * scale, 80), (ref.current?.clientWidth ?? width) - 80)} title={current.label} lines={[{ label: "Cycle time", value: `${formatY(current.y)} days` }, { label: "Finished", value: formatT(current.t) }]} /> : null}
    </div>
  );
}

/** One stacked horizontal bar for a distribution such as tickets by status. */
export function DistributionBar({ title, parts }: { title: string; parts: Array<{ id: string; label: string; value: number; color: string }> }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div className="grid gap-2">
      <div role="img" aria-label={`${title}: ${parts.filter((part) => part.value > 0).map((part) => `${part.label} ${part.value}`).join(", ")}`} className="flex h-3 w-full overflow-hidden border border-line bg-cloud">
        {parts
          .filter((part) => part.value > 0)
          .map((part) => (
            <div key={part.id} title={`${part.label}: ${part.value}`} style={{ width: `${(part.value / total) * 100}%`, background: part.color }} />
          ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
        {parts.map((part) => (
          <li key={part.id} className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2" style={{ background: part.color }} aria-hidden="true" />
            {part.label}
            <span className="tabular font-medium">{part.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
