import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "./Logo";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton rounded-control ${className}`} />;
}

export function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <div className="grid gap-2" aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className={`h-3.5 ${index === lines - 1 ? "w-2/3" : "w-full"}`} />
      ))}
    </div>
  );
}

/** Shows its children only after a short delay, so very fast loads do not flash a placeholder. */
export function Delayed({ ms = 150, children }: { ms?: number; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), ms);
    return () => window.clearTimeout(timer);
  }, [ms]);
  return ready ? children : null;
}

export function Spinner({ label = "Loading", size = 16 }: { label?: string; size?: number }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-[13px] text-neutral">
      <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.25" />
        <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
      <span>{label}</span>
    </span>
  );
}

/** Indeterminate progress bar for operations that take longer than about three seconds. */
export function ProgressBar({ label = "Working" }: { label?: string }) {
  return (
    <div role="progressbar" aria-label={label} className="h-1 w-full overflow-hidden bg-line">
      <div className="indeterminate-bar h-full w-1/4 bg-primary" />
    </div>
  );
}

/** Placeholder for a whole page while its code or data loads. */
export function PageSkeleton() {
  return (
    <Delayed>
      <div className="grid gap-6" role="status" aria-label="Loading page">
        <div className="grid gap-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-2 border border-line bg-surface lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="grid gap-2 border-line p-4 not-first:border-l">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-14" />
            </div>
          ))}
        </div>
        <div className="border border-line bg-surface p-5">
          <SkeletonLines lines={6} />
        </div>
      </div>
    </Delayed>
  );
}

/** Full-screen start-up state shown while the session is checked. */
export function StartupScreen() {
  return (
    <div className="grid min-h-screen place-items-center bg-cloud px-6" role="status" aria-label="Loading Solektra OS">
      <div className="grid w-full max-w-xs justify-items-center gap-5">
        <Logo />
        <div className="w-full">
          <ProgressBar label="Starting Solektra OS" />
        </div>
        <p className="text-[13px] text-neutral">Loading Solektra OS</p>
      </div>
    </div>
  );
}
