/**
 * The Solektra mark: a square with one angled corner and a bolt for energy and work in motion.
 * It stays legible at 16 px. The "mono" variant uses a single color (currentColor) with the bolt cut out.
 */
const BODY = "M0 0H23L32 9V32H0Z";
const BOLT = "M19 4 8 17.5H14.5L13 28 24 14.5H17.5Z";

export function Logo({ size = 32, variant = "color", className = "" }: { size?: number; variant?: "color" | "mono"; className?: string }) {
  if (variant === "mono") {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
        <path d={`${BODY}${BOLT}`} fill="currentColor" fillRule="evenodd" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <path d={BODY} className="fill-primary" />
      <path d={BOLT} className="fill-on-accent" />
    </svg>
  );
}

/** The mark with the product name set beside it. */
export function Wordmark({ size = 36, subtitle = "Solektra Rwanda" }: { size?: number; subtitle?: string | null }) {
  return (
    <div className="flex items-center gap-3">
      <Logo size={size} />
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold tracking-[-0.02em]">Solektra OS</p>
        {subtitle ? <p className="truncate text-[12px] text-neutral">{subtitle}</p> : null}
      </div>
    </div>
  );
}
