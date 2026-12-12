interface ProgressProps {
  /** Percentage from 0 to 100, or null when there is nothing estimated yet. */
  value: number | null;
  label?: string;
  className?: string;
}

/** A thin, sharp-cornered meter with the percentage written next to it. */
export function Progress({ value, label = "Progress", className = "" }: ProgressProps) {
  if (value === null) {
    return <span className={`text-[12px] text-neutral ${className}`}>No estimate</span>;
  }
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <span
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="relative block h-1 w-24 overflow-hidden bg-line"
      >
        <span className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${clamped}%` }} />
      </span>
      <span className="w-9 text-right font-mono text-[12px] text-ink">{clamped}%</span>
    </span>
  );
}
