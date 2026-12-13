import type { ReactNode } from "react";

export interface StatItem {
  label: string;
  value: ReactNode;
  hint?: string;
}

/** A row of figures divided by fine lines. Used at the top of every dashboard. */
export function StatStrip({ items, loading }: { items: StatItem[]; loading?: boolean }) {
  return (
    <dl className="grid grid-cols-2 divide-x divide-y divide-line overflow-hidden border border-line bg-surface sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] lg:divide-y-0">
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3">
          <dt className="text-[12px] text-neutral">{item.label}</dt>
          <dd className="mt-1 text-[22px] font-semibold tracking-[-0.03em] tabular-nums">{loading ? <span className="block h-7 w-12 animate-pulse bg-cloud" /> : item.value}</dd>
          {item.hint && !loading ? <p className="mt-0.5 text-[11px] text-neutral">{item.hint}</p> : null}
        </div>
      ))}
    </dl>
  );
}
